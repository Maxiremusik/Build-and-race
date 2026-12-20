import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack, versionOf } from '../shared/tiles.js';
import { COURSES, getCourse } from '../shared/courses.js';
import { RECORDS } from '../client/local-saves.js';
import { RULESET } from '../shared/physics.js';
import { addPlayer, command, createGame, finish, tickGame } from '../shared/rules.js';
import {
  recordRun,
  getRecord,
  courseGoal,
  hasGhostTrace,
  ghostPose,
  readResume,
  saveResume,
  clearResume,
} from '../client/progress.js';

function memoryStorage() {
  const values = new Map();
  const storage = {
    getItem: (k) => values.get(k) ?? null,
    setItem: (k, v) => values.set(k, v),
    removeItem: (k) => values.delete(k),
  };
  Object.defineProperty(globalThis, 'localStorage', {
    configurable: true,
    value: storage,
  });
  return values;
}

test('course goals count unique official finishes, excluding DNFs and exact custom copies', () => {
  const storage = memoryStorage();
  const palm = getCourse('palm-sprint');
  assert.deepEqual(courseGoal().finished, []);
  assert.equal(courseGoal().course.id, 'palm-sprint');
  for (const time of [null, 0, NaN]) recordRun(palm, time, [], [], 'palm-sprint');
  recordRun({ ...palm, name: 'Replica' }, 40, [], [], 'custom');
  recordRun(makeTrack(), 10, [], [], 'palm-sprint');
  assert.deepEqual(courseGoal().finished, []);
  for (const time of [50, 49, 35]) recordRun(palm, time, [], [], 'palm-sprint');
  assert.deepEqual(courseGoal().finished, ['palm-sprint']);
  assert.equal(courseGoal().course.difficulty, 'Mittel');
  for (const { id } of COURSES) recordRun(getCourse(id), 60, [], [], id);
  const all = courseGoal();
  assert.deepEqual(all.finished, COURSES.map(c => c.id));
  assert.equal(all.best, getRecord(getCourse(all.course.id)).time);
  assert.notEqual(courseGoal(all.course.id).course.id, all.course.id);
  storage.delete(RECORDS);
  assert.deepEqual(courseGoal().finished, all.finished, 'completion survives a physics/layout change');
});

test('legacy times count by exact course layout independent of the name and handling version', () => {
  const storage = memoryStorage();
  const track = { ...getCourse('tidal-viaduct'), name: 'Old title' };
  const key = JSON.stringify([versionOf(track), 'br-old', 'standard']);
  storage.set(RECORDS, JSON.stringify({ [key]: { time: 85 } }));
  assert.deepEqual(courseGoal().finished, ['tidal-viaduct']);
  assert.equal(getRecord(track), null, 'no ghost or lap time crosses handling versions');
});

test('retired records count as finishes without supplying a time or ghost', () => {
  const storage = memoryStorage();
  const track = getCourse('palm-sprint');
  const key = JSON.stringify([versionOf(track), RULESET, 'contact']);
  storage.set(RECORDS, JSON.stringify({ [key]: { time: 1, samples: [[0], [60]] } }));
  assert.deepEqual(courseGoal().finished, ['palm-sprint']);
  assert.equal(getRecord(track), null);
  assert(recordRun(track, 35, [], [15, 35], 'palm-sprint').improved);
  assert.equal(getRecord(track).time, 35);
  assert.deepEqual(getRecord(track).splits, [15, 35]);
});

test('a rematch needs a complete, increasing pose trace through the actual personal best', () => {
  memoryStorage();
  const track = makeTrack();
  const pose = t => [t, 0, 0, 0, 0, 0, 0];
  for (const samples of [undefined, [], [null, pose(60)], [pose(0), null], [pose(0), [...pose(60), NaN]],
    [[0], [60]], [pose(1), pose(60)],
    [pose(0), pose(60), pose(60)], [pose(0), pose(54)]])
    assert.equal(hasGhostTrace({ samples, time: 1 }), false);
  recordRun(track, 1, [pose(0), pose(60)]);
  assert(hasGhostTrace(getRecord(track)));
  assert(hasGhostTrace(recordRun(track, 2, []).record));
  assert(!hasGhostTrace(recordRun(track, .9, []).record));
});
test('personal records use geometry and common handling rules, preserve fastest compatible recording', () => {
  memoryStorage();
  const track = makeTrack(),
    sample = [
      [0, 0, 0, 0, 3.1, 0, 0],
      [6, 1, 0.1, 2, -3.1, 0, 0],
    ];
  assert(recordRun(track, 10, sample).saved);
  assert(!recordRun(track, 12, []).improved);
  const renamed = { ...track, name: 'Neuer Name' };
  assert.equal(getRecord(renamed).time, 10);
  const altered = structuredClone(track);
  altered.tiles[1].type = 'gravel';
  assert.equal(getRecord(altered), null);
  const pos = ghostPose(sample, 3);
  assert.equal(pos.x, 0.5);
  assert.equal(pos.z, 1);
  assert(Math.abs(Math.abs(pos.yaw) - Math.PI) < 1e-6);
  assert.equal(ghostPose(sample, 7), null);
});
test('racing sessions preserve their series and old physics saves remain isolated', () => {
  const values = memoryStorage();
  const state = {
    game: {
      phase: 'race',
      schedule: ['palm-sprint', 'tidal-viaduct'],
      round: 2,
      players: [{ id: 'p', points: 10 }],
    },
    clock: 4,
    tick: 2,
  };
  assert(saveResume(state));
  assert.equal(readResume().game.players[0].points, 10);
  const [key, data] = [...values][0];
  assert.equal(JSON.parse(data).ruleset, RULESET);
  values.set(key, JSON.stringify({ ...JSON.parse(data), ruleset: 'obsolete' }));
  assert.equal(readResume(), null);
  clearResume();
  assert(!values.size);
});

test('a solo race saved with the retired collision setting can be resumed and replayed', () => {
  memoryStorage();
  for (const collisions of [false, true]) {
    const game = createGame({ mapId: 'palm-sprint', raceTime: 90 });
    assert.ok(addPlayer(game, { id: 'p', name: 'Pilot' }).ok);
    assert.ok(command(game, 'p', { kind: 'start' }).ok);
    tickGame(game, game.deadline);
    game.settings.collisions = collisions;
    assert.ok(saveResume({ game }));

    const resumed = readResume().game;
    assert.ok(finish(resumed, 'p', resumed.phaseAt + 60).ok);
    assert.ok(command(resumed, 'p', { kind: 'next' }).ok);
    assert.ok(command(resumed, 'p', { kind: 'new' }).ok);
    assert.ok(command(resumed, 'p', { kind: 'start' }).ok);
    assert.deepEqual(resumed.schedule, ['palm-sprint']);
    assert.equal(resumed.settings.raceTime, 90);
    assert.ok(!('collisions' in resumed.settings));
  }
});

test('ghost retains airborne and ledge poses and never interpolates through a respawn', () => {
  const samples = [
    [0, 5, 6, 0, 0, 0, -0.4, 0, 2, 1, 3, 0],
    [6, 7, 4, 1, 0, 0, -1.2, 0, 2, 0, 0, 0],
    [12, -80, 0, 42, 0, 0, 0, 0, 0, 1, 15, 1],
  ];
  assert.equal(ghostPose(samples, 0).wheelMask, 3);
  assert.equal(ghostPose(samples, 6).grounded, false);
  assert.equal(ghostPose(samples, 11).x, 7);
  assert.equal(ghostPose(samples, 12).x, -80);
  assert.equal(ghostPose(samples, 12).wheelMask, 15);
});

test('evicting old ghost samples retains personal records and split metadata', () => {
  memoryStorage();
  const old = makeTrack();
  recordRun(old, 48, [[0]], [22, 48]);
  for (let i = 1; i < 12; i++) {
    const track = structuredClone(old);
    track.tiles.at(-1).z += i;
    recordRun(track, 10 + i, [[0]], [4, 10 + i]);
  }
  const next = structuredClone(old);
  next.tiles.at(-1).z += 12;
  recordRun(next, 60, []);
  assert.deepEqual(getRecord(old).samples, [[0]], 'a time without a ghost needs no ghost slot');
  recordRun(next, 59, [[0]]);
  assert.equal(getRecord(old).samples, undefined);
  assert.equal(getRecord(old).time, 48);
  assert.deepEqual(getRecord(old).splits, [22, 48]);
  assert(!recordRun(old, 49, [[0]], [25, 49]).improved);
  assert(recordRun(old, 47, [[0]], [20, 47]).improved);
  assert.deepEqual(getRecord(old).splits, [20, 47]);
  assert.deepEqual(getRecord(old).samples, [[0]]);
});

test('a storage budget too small for the pose trace still saves the new best and splits', () => {
  const values = memoryStorage();
  localStorage.setItem = (key, value) => {
    if (value.length > 1500) throw Error('Quota exceeded');
    values.set(key, value);
  };
  const track = makeTrack();
  const { saved, ghostSaved } = recordRun(track, 25, Array(2000).fill([0]), [14, 25]);
  assert(saved);
  assert.equal(ghostSaved, false);
  assert.deepEqual(getRecord(track).splits, [14, 25]);
  assert.equal(getRecord(track).time, 25);
  assert.equal(getRecord(track).samples, undefined);
});
