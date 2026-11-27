import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawnCar, stepCar, STEP } from '../shared/physics.js';
import { newRecording, capturePose, recordControls, restoreRecording } from '../client/run-recording.js';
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
