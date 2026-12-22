import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawnCar, stepCar, STEP } from '../shared/physics.js';
import { newRecording, capturePose, recordControls, restoreRecording } from '../client/run-recording.js';
import { hasGhostTrace } from '../client/progress.js';
import { dragTrack } from './support/drag-track.js';

test('analog inputs can resume and reconstruct the exact fractional finish tick', () => {
  const world = createWorld(dragTrack()), car = spawnCar(world);
  let run = newRecording(), tick = 0;
  capturePose(run, 0, car);
  while (!car.finished && tick < 2000) {
    const inputs = { gas: 0.99673, steer: Math.sin(tick / 30) * 0.012, brake: 0, handbrake: false, respawn: false };
    const controls = recordControls(run, inputs);
    stepCar(world, car, controls, ++tick, STEP);
    capturePose(run, tick, car);
    if (tick === 100) {
      run = restoreRecording(JSON.parse(JSON.stringify(run)), tick);
      assert(run);
    }
  }
  assert(car.finished);
  const verifyWorld = createWorld(dragTrack()), replay = spawnCar(verifyWorld);
  let verifyTick = 0;
  for (const [count, gas, brake, steer, flags] of run.inputs)
    for (let i = 0; i < count; i++)
      stepCar(verifyWorld, replay, { gas: gas / 1000, steer: steer / 1000, brake: brake / 1000,
        handbrake: !!(flags & 1), respawn: !!(flags & 2) }, ++verifyTick, STEP);
  assert.equal(verifyTick, tick);
  assert.equal(replay.finishTick, car.finishTick);
  assert.deepEqual(replay, car);
  assert.equal(restoreRecording({ ...run, inputs: [] }, tick), null);
  assert.equal(restoreRecording({ ...run, samples: [null] }, tick), null);
});

test('a finish rounding to the previous sample keeps the final pose and a playable ghost', () => {
  const run = newRecording(), car = spawnCar(createWorld(dragTrack()));
  capturePose(run, 0, car);
  capturePose(run, 60, car);
  car.z += 1;
  capturePose(run, 60.0004, car, true);
  assert.deepEqual(run.samples.map(row => row[0]), [0, 60]);
  assert.equal(run.samples.at(-1)[3], car.z);
  assert.ok(hasGhostTrace({ samples: run.samples, time: 60.0004 * STEP }));
});

test('resuming checks the same control limits as replay verification', () => {
  const run = newRecording();
  capturePose(run, 0, spawnCar(createWorld(dragTrack())));
  run.inputTicks = 1;
  const input = [1, 1000, 0, -1000, 3];
  run.inputs = [input];
  assert.equal(restoreRecording(run, 1), run);
  for (const [index, value] of [[0, 0], [1, 1001], [2, -1], [3, -1001], [4, 4], [4, 1.5]])
    assert.equal(restoreRecording({ ...run, inputs: [input.with(index, value)] }, 1), null);
});

test('maximum race length keeps the final ghost pose and limits pose and input storage', () => {
  const run = newRecording(), car = { x: 0, y: 0, z: 0, yaw: 0, grounded: true };
  capturePose(run, 0, car);
  for (let tick = 1; tick <= 72_000; tick++) {
    car.z = tick * 0.05;
    recordControls(run, { gas: 1, brake: 0, steer: 0, respawn: tick === 15, handbrake: tick === 16 });
    capturePose(run, tick, car, tick === 72_000);
  }
  assert(run.samples.length <= 3601);
  assert.equal(run.samples[0][0], 0);
  assert.equal(run.samples.at(-1)[0], 72_000);
  assert.deepEqual(run.inputs.map(([, , , , flags]) => flags), [0, 2, 1, 0]);
  assert(restoreRecording(run, 72_000));
});
