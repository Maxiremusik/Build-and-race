import test from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack } from '../shared/tiles.js';
import { RULESET } from '../shared/physics.js';
import {
  recordRun,
  getRecord,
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
  recordRun(old, 48, [[0]], 'standard', [22, 48]);
  for (let i = 1; i < 13; i++) {
    const track = structuredClone(old);
    track.tiles.at(-1).z += i;
    recordRun(track, 10 + i, [[0]], 'standard', [4, 10 + i]);
  }
  assert.equal(getRecord(old).samples, undefined);
  assert.equal(getRecord(old).time, 48);
  assert.deepEqual(getRecord(old).splits, [22, 48]);
  assert(!recordRun(old, 49, [[0]], 'standard', [25, 49]).improved);
  assert(recordRun(old, 47, [[0]], 'standard', [20, 47]).improved);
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
  const { saved, ghostSaved } = recordRun(track, 25, Array(2000).fill([0]), 'standard', [14, 25]);
  assert(saved);
  assert.equal(ghostSaved, false);
  assert.deepEqual(getRecord(track).splits, [14, 25]);
  assert.equal(getRecord(track).time, 25);
  assert.equal(getRecord(track).samples, undefined);
});
