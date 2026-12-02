import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { createRaceServer } from '../server/index.js';
import { startTrace, advanceTrace } from '../server/replay-trace.js';
import { openStore } from '../server/store.js';
import { createWorld, RULESET, spawnCar, stepCar, STEP } from '../shared/physics.js';
import { getCourse, getCourseLine } from '../shared/courses.js';
import { versionOf } from '../shared/tiles.js';
import { dragTrack } from './support/drag-track.js';
import { makeCourseDriver } from './support/course-driver.js';
import { newRecording, recordControls } from '../client/run-recording.js';

const digest = (track) => createHash('sha256').update(versionOf(track)).digest('hex');

async function directory(t) {
  const dir = await mkdtemp(join(tmpdir(), 'build-race-ranking-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  return dir;
}

function fullThrottle(track) {
  const world = createWorld(track), car = spawnCar(world);
  let ticks = 0;
  while (!car.finished && ticks < 1800) stepCar(world, car, { gas: 1 }, ++ticks, STEP);
  assert.ok(car.finished && car.checkpoint === 1, 'test driver really crosses the finish');
  const seconds = (tick) => Math.round(tick * STEP * 1000) / 1000;
  return { ticks, time: seconds(car.finishTick), checkpointTime: seconds(car.lastCheckpointTick) };
}

test('anonymous boards replay the controls, validate limits and keep only the best run per browser', async (t) => {
  const app = createRaceServer({ dataDir: await directory(t), maxTiles: 10, maxMoving: 0 });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const path = 'http://127.0.0.1:' + port + '/api/leaderboard';
  const headers = { 'Content-Type': 'application/json' };
  const post = (body, key, query = false) => fetch(path + (query ? '/query' : ''), {
    method: 'POST',
    headers: { ...headers, ...(key ? { Authorization: 'Bearer ' + key } : {}) },
    body: JSON.stringify(body),
  });
  const track = dragTrack(), { ticks, time, checkpointTime } = fullThrottle(track);
  const run = { name: 'Lea', ruleset: RULESET, track, inputs: [[ticks, 1000, 0, 0, 0]] };

  // Neither public playback nor sector times can be supplied by the client.
  const submitted = await post({ ...run, time: 0.001, splits: [0], samples: [[0]],
    car: 'rally', color: '#abcdef' });
  assert.equal(submitted.status, 200);
  const first = await submitted.json(), key = first.guestKey;
  assert.equal(key.length, 48);
  assert.equal(first.total, 1);
  assert.equal(first.layout, digest(track));
  const id = first.personal.replayId;
  assert.equal(typeof id, 'string');
  assert.deepEqual(first.personal, { name: 'Lea', rank: 1, time, replayId: id, splits: [checkpointTime, time] });
  assert.equal(first.entries[0].isMe, true);
  const replayPath = path + '/replay/' + id;
  const replay = await (await fetch(replayPath)).json();
  assert.deepEqual(replay.splits, first.personal.splits);
  assert.equal(replay.time, time);
  assert.equal(replay.layout, digest(track));
  assert.equal(replay.startTick, 0);
  assert.equal(replay.car, 'rally');
  assert.equal(replay.color, '#abcdef');
  assert.ok(!('owner' in replay) && !('guestKey' in replay) && !('inputs' in replay));
  assert.equal(replay.samples[0][0], 0);
  assert.ok(Math.abs(replay.samples.at(-1)[0] * STEP - time) < 0.001);
  assert.ok(replay.samples.length <= 3601 && replay.samples.every((row) => row.length === 12));
  assert.equal((await fetch(replayPath, { method: 'POST' })).status, 405);
  assert.equal((await fetch(path + '/replay/missing')).status, 404);
  assert.deepEqual(first.versions, [RULESET]);
  const slower = await (await post({ ...run, name: 'Lea 2', inputs: [[60, 0, 0, 0, 0], ...run.inputs] }, key)).json();
  assert.equal(slower.total, 1);
  assert.equal(slower.personal.time, time);
  assert.equal(slower.personal.name, 'Lea 2');
  assert.equal(slower.personal.replayId, id);
  assert.deepEqual((await (await fetch(replayPath)).json()).samples, replay.samples);
  await post({ ...run, name: 'Lea 2' });
  const tied = await (await post({ track: { ...track, name: 'Andere Beschriftung' } }, key, true)).json();
  assert.equal(tied.total, 2);
  assert.deepEqual(tied.entries.map((e) => e.rank), [1, 1]);
  assert.equal(tied.personal.rank, 1);
  const contact = await (await fetch(path + '?layout=' + tied.layout + '&mode=contact')).json();
  assert.equal(contact.total, 0);
  assert.equal(contact.personal, null);
  const builtin = await (await fetch(path + '?course=palm-sprint')).json();
  assert.equal(builtin.layout, digest(getCourse('palm-sprint')));
  assert.equal(builtin.total, 0);
  const coast = getCourse('palm-sprint'), world = createWorld(coast), car = spawnCar(world);
  const drive = makeCourseDriver(getCourseLine('palm-sprint')), recording = newRecording();
  for (let tick = 1; tick <= 14400 && !car.finished; ++tick)
    stepCar(world, car, recordControls(recording, drive(car)), tick);
  assert.ok(car.finished, 'analog browser recording crosses the authored coastal course');
  const coastRun = await post({ ...run, track: coast, inputs: recording.inputs }, key);
  assert.equal(coastRun.status, 200);
  const coastBoard = await coastRun.json();
  assert.equal(coastBoard.personal.time, Math.round(car.finishTick * STEP * 1000) / 1000);
  assert.equal(coastBoard.layout, builtin.layout);
  assert.equal((await post({ ...run, inputs: [[ticks - 1, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[ticks + 1, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[72001, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[10, 1001, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, ruleset: RULESET + '-old' })).status, 422);
  assert.equal((await post({ ...run, car: 'unknown' })).status, 422);
  assert.equal((await post({ track, ruleset: {} }, null, true)).status, 400);
  assert.equal((await post({ track, ruleset: 'unknown' }, null, true)).status, 404);
  assert.equal((await post({ ...run, track: { ...track, tiles: [] } })).status, 422);
  assert.equal((await post({ track, mode: 'arbitrary' }, null, true)).status, 400);
  assert.equal((await post({ padding: 'x'.repeat(2560 * 1024) })).status, 413);
  assert.equal((await fetch(path + '?layout=' + tied.layout, { method: 'DELETE' })).status, 405);
});

test('schema migration keeps previous data; rankings survive reopen with shared places and personal ranks outside the top 50', async (t) => {
  const dir = await directory(t);
  const old = new DatabaseSync(join(dir, 'build-race.sqlite'));
  old.exec("CREATE TABLE guests(owner TEXT PRIMARY KEY); INSERT INTO guests VALUES('original'); PRAGMA user_version=1;");
  old.close();
  const store = openStore(dir), layout = digest(dragTrack());
  let last;
  for (let i = 0; i < 52; ++i) {
    last = store.identify();
    store.recordBest(layout, RULESET, 'standard', last.owner, 'Gast', 20 + i);
  }
  store.recordBest(layout, RULESET, 'contact', last.owner, 'Gast', 9);
  store.recordBest(layout, 'older-rules', 'standard', last.owner, 'Gast', 8);
  store.close();

  const reopened = openStore(dir);
  try {
    const owner = reopened.ownerOf(last.key);
    const board = reopened.leaderboard(layout, RULESET, 'standard', owner);
    assert.equal(board.entries.length, 50);
    assert.equal(board.total, 52);
    assert.deepEqual(board.personal, { rank: 52, name: 'Gast', time: 71 });
    assert.deepEqual(reopened.leaderboard(layout, RULESET, 'contact', owner).personal, { rank: 1, name: 'Gast', time: 9 });
    assert.equal(reopened.ownerOf('wrong'), null);
    assert.equal(reopened.leaderboard(layout, RULESET, 'standard', null).personal, null);
  } finally { reopened.close(); }

  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 3);
    assert.equal(db.prepare("SELECT count(*) AS n FROM guests WHERE owner='original'").get().n, 1);
  } finally { db.close(); }
});

test('v2 best runs stay accessible across rulesets; ties enrich a legacy best and only improvements replace its replay', async (t) => {
  const dir = await directory(t), track = dragTrack(), layout = digest(track);
  const { ticks, time } = fullThrottle(track);
  const key = 'f'.repeat(48);
  const owner = createHash('sha256').update(key).digest('hex');
  const legacy = new DatabaseSync(join(dir, 'build-race.sqlite'));
  legacy.exec(`PRAGMA user_version = 2;
    CREATE TABLE guests(owner TEXT PRIMARY KEY);
    CREATE TABLE best_runs(layout TEXT NOT NULL, ruleset TEXT NOT NULL, mode TEXT NOT NULL,
      owner TEXT NOT NULL REFERENCES guests, name TEXT NOT NULL, millis INTEGER NOT NULL,
      PRIMARY KEY(layout,ruleset,mode,owner));`);
  legacy.prepare('INSERT INTO guests VALUES(?)').run(owner);
  const insert = legacy.prepare("INSERT INTO best_runs VALUES(?,?,'standard',?,'Vor Update',?)");
  insert.run(layout, RULESET, owner, Math.round((time + 1) * 1000));
  insert.run(layout, 'br-bicycle-v6', owner, 1000);
  legacy.close();
  const app = createRaceServer({ dataDir: dir });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const path = 'http://127.0.0.1:' + port + '/api/leaderboard';
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key };
  const read = (suffix) => fetch(path + suffix, { headers }).then((res) => res.json());
  const archived = await read('?layout=' + layout + '&ruleset=br-bicycle-v6');
  assert.equal(archived.total, 1);
  assert.deepEqual(archived.versions, [RULESET, 'br-bicycle-v6']);
  assert.deepEqual(archived.personal, { rank: 1, name: 'Vor Update', time: 1 });
  const run = (idle) => fetch(path, { method: 'POST', headers, body: JSON.stringify({
    ruleset: RULESET, track, name: 'Pilot',
    inputs: [...(idle ? [[idle, 0, 0, 0, 0]] : []), [ticks, 1000, 0, 0, 0]],
  }) }).then((res) => res.json());
  const slow = await run(120);
  assert.equal(slow.personal.replayId, undefined);
  const tied = await run(60);
  const id = tied.personal.replayId;
  assert.ok(id);
  assert.equal((await run(60)).personal.replayId, id);
  const faster = await run(0);
  assert.ok(faster.personal.replayId && faster.personal.replayId !== id);
  assert.equal(faster.personal.time, time);
  assert.equal((await fetch(path + '/replay/' + id)).status, 404);
  assert.equal((await read('/replay/' + faster.personal.replayId)).time, time);
  assert.deepEqual(await read('?layout=' + layout + '&ruleset=br-bicycle-v6'), archived);
});

test('public online trajectory rebases on a full restart and retains a checkpoint split across a recovery', () => {
  const world = createWorld(dragTrack()), car = spawnCar(world, 2);
  let tick = 0, trace = startTrace(car);
  function drive(input) {
    stepCar(world, car, input, ++tick);
    trace = advanceTrace(trace, car, tick);
  }
  while (car.checkpoint === 0 && tick < 1000) drive({ gas: 1 });
  const firstSplit = trace.splits[0];
  assert.ok(firstSplit > 0);
  drive({ respawn: true });
  assert.deepEqual(trace.splits, [firstSplit]);
  drive({});
  drive({ respawn: true });
  assert.equal(trace.startTick, tick);
  assert.deepEqual(trace.splits, []);
  assert.deepEqual(trace.samples.map(([t]) => t), [0]);
  while (!car.finished && tick < 2000) drive({ gas: 1 });
  assert.ok(car.finished);
  assert.equal(trace.splits[0], firstSplit);
  assert.equal(trace.splits.length, 2);
  assert.equal(trace.splits[1], Math.round((car.finishTick - trace.startTick) * STEP * 1000) / 1000);
  assert.equal(trace.samples.at(-1)[0], Math.round((car.finishTick - trace.startTick) * 1000) / 1000);
});
