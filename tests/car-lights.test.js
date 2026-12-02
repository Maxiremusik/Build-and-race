import test from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawnCar, stepCar } from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';
import { animateCar, makeCar, MODELS } from '../client/graphics/cars.js';
import { makeFarCar, updateFarCarLights } from '../client/graphics/car-lod.js';
import { Palette, removeBatch } from '../client/graphics/primitives.js';
import { dragTrack } from './support/drag-track.js';

test('a light brake application reaches the rear lamps of each networked model', () => {
  const world = createWorld(dragTrack());
  const car = spawnCar(world);
  for (let tick = 1; tick <= 60; tick++) stepCar(world, car, { gas: 1 }, tick);
  const cruising = unpackCar(packCar(car));
  stepCar(world, car, { brake: 0.4 }, 61);
  const braking = unpackCar(packCar(car));
  stepCar(world, car, {}, 62);
  const released = unpackCar(packCar(car));
  assert.equal(cruising.brakeLights, false);
  assert.equal(braking.brakeLights, true);
  assert.equal(braking.hardBraking, false);
  assert.equal(released.brakeLights, false);

  const palette = new Palette();
  for (const model of MODELS) {
    const rig = makeCar(palette, model);
    const neighbour = makeCar(palette, model);
    const distant = makeFarCar(palette, rig, false);
    const distantColors = distant.geometry.attributes.color.array;
    const cruisingColors = distantColors.slice();
    const { tailLenses } = rig.userData;
    animateCar(rig, cruising);
    const restingRed = tailLenses.material.color.r;
    animateCar(rig, braking);
    updateFarCarLights(distant, braking);
    assert.ok(tailLenses.material.color.r > restingRed, model);
    assert.equal(neighbour.userData.tailLenses.material.color.r, restingRed, model);
    assert.ok(distantColors.some((value, i) =>
      i % 3 === 0 && value > cruisingColors[i]), model + ' distant lamps');
    animateCar(rig, released);
    updateFarCarLights(distant, released);
    assert.equal(tailLenses.material.color.r, restingRed, model);
    assert.deepEqual(distantColors, cruisingColors, model);
    removeBatch(rig);
    removeBatch(neighbour);
    removeBatch(distant);
  }
  palette.dispose();
});
