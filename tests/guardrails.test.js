import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createWorld, spawnCar, stepCar, collideCars, wheelFootprint } from '../shared/physics.js';

function tile(type, x, z, rot = 0, h = 0) {
  return { id: [type, x, z, h].join('-'), type, x, z, rot, h };
}

function outerFace(car, nx, nz) {
  let furthest = -Infinity;
  for (const x of [-1.22, 1.22])
    for (const z of [-2.2, 2.2])
      for (const height of [0.08, 1.24]) {
        const point = wheelFootprint(car, x, z, undefined, height);
        furthest = Math.max(furthest, point.x * nx + point.z * nz);
      }
  return furthest;
}

test('angled bumpers contact visible guardrails from either side and on rotated tiles', () => {
  for (const rot of [0, 1, 2, 3]) {
    const world = createWorld({ tiles: [tile('guardrail', 0, 0, rot)] });
    for (const side of [-1, 1]) {
      const road = rot * Math.PI / 2;
      const nx = side * Math.cos(road), nz = -side * Math.sin(road);
      const car = spawnCar(world);
      const yaw = road + side * 0.75;
      Object.assign(car, { x: 2 * nx, z: 2 * nz, yaw, vx: 80 * Math.sin(yaw), vz: 80 * Math.cos(yaw) });
      for (let tick = 1; tick <= 3; tick++) {
        stepCar(world, car, {}, tick);
        assert.ok(outerFace(car, nx, nz) <= 5.001);
      }
      assert.ok(car.hitTick > 0);
      assert.ok(Math.abs(car.vx * nx + car.vz * nz) < 0.01);
    }
  }
});

test('grazing alternating guardrail/bridge seams preserves forward momentum', () => {
  const types = ['guardrail', 'guardrail', 'bridge', 'guardrail', 'bridge', 'bridge', 'guardrail'];
  const world = createWorld({ tiles: types.map((type, i) => tile(type, 0, i, (i % 2) * 2)) });
  const car = spawnCar(world);
  Object.assign(car, { x: 3.55, z: -4, yaw: 0.075, vx: 3.2, vz: 42 });
  for (let tick = 1; tick <= 100; tick++) {
    stepCar(world, car, { gas: 1 }, tick);
    assert.ok(outerFace(car, 1, 0) <= 5.001);
    assert.ok(car.vz > 39, 'interior end caps must not stop the car');
  }
  assert.equal(car.respawns, 0);
  assert.ok(car.z > 65);
});

test('a fast car cannot cross an entire rail in one substep or enter through its exposed end', () => {
  const world = createWorld({ tiles: [tile('straight', 0, -1), tile('guardrail', 0, 0)] });
  const car = spawnCar(world);
  Object.assign(car, { x: 0, z: 0, yaw: Math.PI / 2, vx: 18000 });
  stepCar(world, car, {}, 1);
  assert.ok(outerFace(car, 1, 0) <= 5.001);
  assert.ok(Math.abs(car.vx) < 0.01);
  const end = spawnCar(world);
  Object.assign(end, { x: 4.55, z: -9.5, vz: 160 });
  stepCar(world, end, {}, 2);
  assert.ok(outerFace(end, 0, 1) < -5.99);
  assert.ok(end.vz <= 0.01);
});

test('the height of a rail permits jumping clear or driving on a lower road', () => {
  for (const [h, y] of [[0, 1.6], [1, 0]]) {
    const world = createWorld({ tiles: [tile('bridge', 0, 0, 0, h), tile('wide', 0, 0)] });
    const car = spawnCar(world);
    Object.assign(car, { x: 2, z: 0, y, yaw: Math.PI / 2, vx: 300, grounded: false, wheelMask: 0 });
    stepCar(world, car, {}, 1);
    assert.ok(car.x > 6.5);
    assert.ok(car.hitTick < 0);
  }
});

test('a multiplayer side impact cannot push the outer wheels through the rail', () => {
  const world = createWorld({ tiles: [tile('guardrail', 0, 0)] });
  const inside = spawnCar(world), outside = spawnCar(world);
  Object.assign(inside, { x: 2.9, z: 0, vx: 6 });
  Object.assign(outside, { x: 3.78, z: 0 });
  collideCars([inside, outside], 20, world);
  assert.ok(outerFace(outside, 1, 0) <= 5.001);
  assert.ok(outside.vx <= 0.001);
});
