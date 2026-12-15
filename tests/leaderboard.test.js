import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { request } from 'node:http';
import { createRaceServer } from '../server/index.js';
import { startTrace, advanceTrace } from '../server/replay-trace.js';
import { openStore } from '../server/store.js';
import { createWorld, RULESET, spawnCar, stepCar, STEP } from '../shared/physics.js';
import { getCourse, getCourseLine } from '../shared/courses.js';
import { versionOf } from '../shared/tiles.js';
import { insertContactRun } from './support/legacy-run.js';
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
  const run = { publication: 1, name: 'Lea', ruleset: RULESET, track, inputs: [[ticks, 1000, 0, 0, 0]] };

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
  assert.deepEqual(first.personal, { name: 'Lea', rank: 1, time, replayId: id, ruleset: RULESET, splits: [checkpointTime, time] });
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
  assert.ok(!('versions' in first) && !('ruleset' in first));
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
  const boardUrl = path + '?layout=' + tied.layout;
  assert.equal((await fetch(boardUrl + '&mode=contact')).status, 400);
  assert.equal((await post({ track, mode: 'contact' }, key, true)).status, 400);
  assert.equal((await post({ ...run, mode: 'contact' }, key)).status, 422);
  assert.deepEqual(await (await fetch(boardUrl + '&mode=standard')).json(), await (await fetch(boardUrl)).json());
  assert.equal((await fetch(path + '?course=unknown')).status, 400);
  const courseUrl = path + '?course=caldera-rift';
  const builtin = await (await fetch(courseUrl)).json();
  assert.equal(builtin.layout, digest(getCourse('caldera-rift')));
  assert.equal(builtin.total, 0);
  const caldera = getCourse('caldera-rift'), world = createWorld(caldera), car = spawnCar(world);
  const drive = makeCourseDriver(getCourseLine('caldera-rift')), recording = newRecording();
  for (let tick = 1; tick <= 14400 && !car.finished; ++tick)
    stepCar(world, car, recordControls(recording, drive(car)), tick);
  assert.ok(car.finished, 'analog browser recording crosses the authored Caldera course');
  const calderaRun = await post({ ...run, track: caldera, inputs: recording.inputs }, key);
  assert.equal(calderaRun.status, 200);
  const calderaBoard = await calderaRun.json();
  assert.equal(calderaBoard.personal.time, Math.round(car.finishTick * STEP * 1000) / 1000);
  assert.equal(calderaBoard.layout, builtin.layout);
  const listed = await (await fetch(courseUrl, { headers: { Authorization: 'Bearer ' + key } })).json();
  assert.deepEqual(listed.personal, calderaBoard.personal);
  assert.equal(listed.personal.splits.length, car.checkpoint + 1);
  const calderaReplay = await (await fetch(path + '/replay/' + listed.personal.replayId)).json();
  assert.equal(calderaReplay.layout, builtin.layout);
  assert.equal(calderaReplay.time, listed.personal.time);
  assert.equal((await post({ ...run, inputs: [[ticks - 1, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[ticks + 1, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[72001, 1000, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, inputs: [[10, 1001, 0, 0, 0]] })).status, 422);
  assert.equal((await post({ ...run, ruleset: RULESET + '-old' })).status, 422);
  assert.equal((await post({ ...run, car: 'unknown' })).status, 422);
  const legacyQuery = await post({ track, ruleset: 'unknown' }, key, true);
  assert.equal(legacyQuery.status, 200);
  assert.deepEqual(await legacyQuery.json(), tied);
  assert.equal((await post({ ...run, track: { ...track, tiles: [] } })).status, 422);
  assert.equal((await post({ track, mode: 'arbitrary' }, null, true)).status, 400);
  assert.equal((await fetch(path + '?layout=' + tied.layout, { method: 'DELETE' })).status, 405);
});

test('leaderboard rejects oversized uploads by declared and streamed size', async (t) => {
  const app = createRaceServer({ dataDir: await directory(t) });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const url = 'http://127.0.0.1:' + port + '/api/leaderboard';
  const limit = 2560 * 1024;
  for (const declared of [true, false]) {
    const status = await new Promise((resolve, reject) => {
      const headers = { 'Content-Type': 'application/json' };
      if (declared) headers['Content-Length'] = limit + 1;
      const req = request(url, { method: 'POST', headers, agent: false }, (res) => {
        res.resume();
        resolve(res.statusCode);
      });
      req.on('error', reject);
      req.setTimeout(5000, () => req.destroy(new Error('Missing upload rejection')));
      // Wait for early rejection without racing the server's connection close.
      if (declared) req.flushHeaders();
      else {
        req.write(' '.repeat(limit));
        req.end('0');
      }
    });
    assert.equal(status, 413, declared ? 'Content-Length' : 'chunked');
  }
});

test('the seven returning course IDs expose best times stored under their original layout keys', async (t) => {
  // These keys come from the published layouts before Skyport Rush was added.
  const layouts = {
    'caldera-rift': 'f5cb956b120f3de2373ca51233c66b9e1a8b80cc1459fea5449c9a67d28638e1',
    'palm-sprint': '13f80ee85deda1762eca41b158096708b2f6d5413e8fe0aee06e3cfb0d8de99e',
    'tidal-viaduct': '77068929cb1f63c7dce6040255ac2f3d432f35669246e42e4e1070925b10f095',
    'neon-switchback': 'fcfc90c5f7042e38d1c172a7ef5fa21cb27faa815310464a79442744b0206f35',
    'midnight-express': 'fed948567485f471efb76235d979a18c4cce9e8159c2c4ce06cef2f1d7d19efa',
    'redrock-rally': 'e6e86582a671faf6092dfaa341e06e0108296e4feafd782ab16231413fe5c928',
    'summit-run': '890989e20bcf5b808740ff82a2b704eded820a74476080eb66f42c5cf895c43e',
  };
  const dir = await directory(t);
  const store = openStore(dir);
  const guest = store.identify();
  try {
    for (const [id, layout] of Object.entries(layouts))
      store.recordBest(layout, RULESET, guest.owner, id, 100);
  } finally { store.close(); }

  const app = createRaceServer({ dataDir: dir });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  for (const [id, layout] of Object.entries(layouts)) {
    const response = await fetch('http://127.0.0.1:' + port + '/api/leaderboard?course=' + id, {
      headers: { Authorization: 'Bearer ' + guest.key },
    });
    assert.equal(response.status, 200, id);
    const board = await response.json();
    assert.equal(board.layout, layout);
    assert.equal(board.total, 1);
    assert.deepEqual(board.personal, { rank: 1, name: id, time: 100, ruleset: RULESET });
  }
});

test('schema migration keeps previous data; rankings survive reopen with shared places and personal ranks outside the top 50', async (t) => {
  const dir = await directory(t);
  const old = new DatabaseSync(join(dir, 'build-race.sqlite'));
  old.exec("CREATE TABLE guests(owner TEXT PRIMARY KEY); INSERT INTO guests VALUES('original'); PRAGMA user_version=1;");
  old.close();
  const store = openStore(dir), layout = digest(dragTrack());
  let last;
  const cutoff = [];
  for (let i = 0; i < 52; ++i) {
    last = store.identify();
    if (i >= 49) cutoff.push(last);
    store.recordBest(layout, RULESET, last.owner, 'Gast', 20 + i);
    store.recordBest(layout, 'older-rules', last.owner, 'Gast', 30 + i);
  }
  for (const guest of cutoff)
    store.recordBest(layout, 'older-rules', guest.owner, 'Gast', 69);
  store.close();

  const legacy = new DatabaseSync(join(dir, 'build-race.sqlite'));
  const retired = insertContactRun(legacy, layout, RULESET, last.owner);
  legacy.close();
  const reopened = openStore(dir);
  try {
    // Three guests share place 50; lexical owner order makes only one visible.
    const [visible, hidden] = [...cutoff].sort((a, b) => a.owner.localeCompare(b.owner));
    const expected = guest => ({ rank: 50, name: 'Gast', time: 69,
      ruleset: guest === cutoff[0] ? RULESET : 'older-rules' });
    const owner = reopened.ownerOf(hidden.key);
    const board = reopened.leaderboard(layout, owner);
    assert.equal(board.entries.length, 50);
    assert.equal(board.total, 52);
    assert.deepEqual(board.personal, expected(hidden));
    const { reportId, ...publicRow } = board.entries.at(-1);
    assert.match(reportId, /^[a-f0-9]{32}$/);
    assert.deepEqual(publicRow, expected(visible));
    assert.equal(reopened.leaderboard(layout, visible.owner).entries.at(-1).isMe, true);
    assert.ok(!board.entries.some((r) => r.isMe));
    assert.equal(reopened.readReplay(retired.id), null);
    assert.equal(reopened.ownerOf('wrong'), null);
    assert.equal(reopened.leaderboard(layout, null).personal, null);
  } finally { reopened.close(); }

  const db = new DatabaseSync(join(dir, 'build-race.sqlite'));
  try {
    assert.equal(db.prepare('PRAGMA user_version').get().user_version, 7);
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
  insert.run(layout, 'br-bicycle-v6', owner, Math.round((time + 1) * 1000));
  legacy.prepare('INSERT INTO guests VALUES(?)').run('legacy-rival');
  insert.run(layout, 'br-bicycle-v5', 'legacy-rival', 1000);
  legacy.close();
  const app = createRaceServer({ dataDir: dir });
  const { port } = await app.listen(0, '127.0.0.1');
  t.after(() => app.close());
  const path = 'http://127.0.0.1:' + port + '/api/leaderboard';
  const headers = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + key };
  const read = (suffix) => fetch(path + suffix, { headers }).then((res) => res.json());
  const archived = await read('?layout=' + layout + '&ruleset=br-bicycle-v6');
  assert.equal(archived.total, 2);
  assert.equal(archived.entries[0].time, 1);
  assert.deepEqual(archived.personal, { rank: 2, name: 'Vor Update', time: time + 1, ruleset: RULESET });
  assert.deepEqual(await read('?layout=' + layout), archived);
  const run = (idle) => fetch(path, { method: 'POST', headers, body: JSON.stringify({
    publication: 1, ruleset: RULESET, track, name: 'Pilot',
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
  assert.deepEqual((await read('?layout=' + layout + '&ruleset=br-bicycle-v6')).entries, faster.entries);
  assert.equal(faster.entries[0].time, 1);
  assert.equal(faster.personal.rank, 2);
  assert.equal((await read('/replay/' + faster.personal.replayId)).ruleset, RULESET);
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

test('all-time ties pick a matching replay, current rules then a stable historical run; other layouts stay separate', async (t) => {
  const dir = await directory(t), layout = digest(dragTrack());
  const store = openStore(dir);
  try {
    const { owner } = store.identify();
    const record = (rules, seconds, marker) => {
      const replay = marker ? { startTick: 0, car: 'kart', color: '#fdfdfd',
        splits: [marker, seconds], samples: [[0, marker], [seconds * 60, marker]] } : undefined;
      store.recordBest(layout, rules, owner, rules, seconds, replay);
    };
    const best = () => store.leaderboard(layout, owner).personal;
    record(RULESET, 20);
    record('history-b', 20, 5);
    record('history-a', 20, 6);
    const historic = best();
    assert.deepEqual(historic.splits, [6, 20]);
    assert.equal(store.readReplay(historic.replayId).ruleset, 'history-a');
    record(RULESET, 20, 4);
    const current = best();
    assert.deepEqual(current.splits, [4, 20]);
    assert.equal(store.readReplay(current.replayId).ruleset, RULESET);
    record('history-b', 18, 3);
    const fastest = best();
    assert.deepEqual(fastest.splits, [3, 18]);
    assert.equal(fastest.name, 'history-b');
    assert.equal(store.readReplay(fastest.replayId).time, 18);
    assert.deepEqual(store.readReplay(historic.replayId).splits, [6, 20]);
    assert.deepEqual(store.readReplay(current.replayId).splits, [4, 20]);
    record('legacy', 17);
    assert.deepEqual(best(), { rank: 1, name: 'legacy', time: 17, ruleset: 'legacy' });
    store.recordBest(digest(getCourse('caldera-rift')), RULESET, owner, 'Neue Strecke', 6);
    assert.deepEqual(best(), { rank: 1, name: 'legacy', time: 17, ruleset: 'legacy' });
  } finally { store.close(); }
});
