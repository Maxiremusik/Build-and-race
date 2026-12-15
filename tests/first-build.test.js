import assert from 'node:assert/strict';
import test from 'node:test';
import { bridgeState, firstBuild, gap } from '../client/first-build.js';
import { editTrack, validateTrack } from '../shared/tiles.js';
import { createWorld, spawnCar, stepCar } from '../shared/physics.js';

test('first build needs one aligned straight and drives through the required gate to the finish', () => {
  const draft = firstBuild('Sprint', 'coast');
  const place = (type, rot) => editTrack(draft, { kind: 'place', tile: { ...gap, h: 0, type, rot } }).track;
  assert.equal(bridgeState(draft), 'empty');
  for (const rot of [0, 1, 2, 3]) {
    assert.equal(bridgeState(place('curve90', rot)), 'wrong');
    const track = place('straight', rot);
    if (rot % 2 === 0) {
      assert.equal(bridgeState(track), 'wrong');
      continue;
    }
    assert.equal(bridgeState(track), 'connected');
    assert(validateTrack(track).ok);
    const world = createWorld(track);
    const car = spawnCar(world);
    for (let tick = 1; tick <= 600 && !car.finished; tick++)
      stepCar(world, car, { gas: 1 }, tick);
    assert.equal(car.checkpoint, 1);
    assert(car.finished);
    assert.equal(car.respawns, 0);
  }
  assert.equal(bridgeState(draft), 'empty');
});
