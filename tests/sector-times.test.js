import assert from 'node:assert/strict';
import test from 'node:test';
import { createWorld, RULESET, spawnCar, stepCar } from '../shared/physics.js';
import { versionOf } from '../shared/tiles.js';
import { captureSplits } from '../shared/replay.js';
import { compatibleRival, formatDuration, keySector, sectorTime, splitDelta } from '../client/sector-times.js';
import { dragTrack } from './support/drag-track.js';

test('sector spotlight finds the largest relative change or the longest known first-run sector', () => {
  assert.deepEqual(keySector([8, 17, 19]), { index: 1, time: 9, other: null, difference: null });
  assert.deepEqual(keySector([8, 17, 19], [8, 16, 21]), { index: 2, time: 2, other: 5, difference: -3000 });
  assert.equal(keySector([null, 11, 20], [7, 12, 17]).difference, 4000);
  assert.equal(keySector([null, 11]), undefined);
});

test('local sector times come from checkpoint crossings and the fractional finish', () => {
  const world = createWorld(dragTrack());
  const car = spawnCar(world);
  const splits = [];
  for (let tick = 1; !car.finished && tick <= 2000; tick++) {
    stepCar(world, car, {gas: 1}, tick);
    captureSplits(splits, car);
  }
  assert(car.finished);
  assert.equal(splits.length, world.checkpoints.length + 1);
  assert.equal(splits[0], Math.round(car.lastCheckpointTick * 1000 / 60) / 1000);
  assert.equal(splits.at(-1), Math.round(car.finishTick * 1000 / 60) / 1000);
  assert.equal(Math.round(1000 * (sectorTime(splits, 0) + sectorTime(splits, 1))),
    Math.round(1000 * splits.at(-1)));
});

test('online splits respect restart ticks and never fabricate a skipped sector', () => {
  const splits = [];
  captureSplits(splits, {runStartTick: 120, checkpoint: 2, lastCheckpointTick: 261});
  captureSplits(splits, {runStartTick: 120, checkpoint: 2, lastCheckpointTick: 261, finished: true, finishTick: 338.4});
  assert.equal(sectorTime(splits, 0), null);
  assert.equal(sectorTime(splits, 1), null);
  assert.equal(sectorTime(splits, 2), 1.29);
  assert.equal(splitDelta(sectorTime(splits, 1), 2), '');
});

test('ghost challenges use the same layout and standard handling across physics versions', () => {
  const track = dragTrack(), replay = { time: 16, samples: [[0]], ruleset: RULESET, mode: 'standard',
    trackVersion: versionOf(track) };
  assert.equal(compatibleRival(replay, track), replay);
  const oldRun = { ...replay, ruleset: 'older' };
  assert.equal(compatibleRival(oldRun, track), oldRun);
  for (const overrides of [{ mode: 'contact' }, { trackVersion: 'other' }, { samples: [] }])
    assert.equal(compatibleRival({ ...replay, ...overrides }, track), null);
  assert.equal(compatibleRival(null, track), null);
});

test('race clock, ghost times and split deltas carry minutes and preserve ties', () => {
  assert.equal(formatDuration(59.9995), '1:00.000');
  assert.equal(formatDuration(119.999, 2), '2:00.00');
  assert.equal(formatDuration(0.001), '0:00.001');
  assert.equal(splitDelta(5.6503, 5.6501), '±0.000 s');
  assert.equal(splitDelta(5.65, 5.651), '−0.001 s');
  assert.equal(splitDelta(5.651, 5.65), '+0.001 s');
});
