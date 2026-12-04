import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getCourse, getCourseLine } from '../shared/courses.js';
import {
  createWorld,
  spawnCar,
  stepCar,
  sampleSurface,
  sampleSupport,
  wheelFootprint,
  WHEEL_PATCHES,
} from '../shared/physics.js';
import { sampleCourseTerrain } from '../shared/course-terrain.js';

test('cliffside and island terrain is versioned with the road geometry', () => {
  const track = getCourse('summit-run', { includeRetired: true }),
    world = createWorld(track);
  const copy = {
    ...track,
    name: 'Kopie',
    tiles: [...track.tiles]
      .reverse()
      .map((t, i) => ({ ...t, id: 'part-' + i })),
  };
  assert.ok(world.terrain);
  assert.equal(createWorld(copy).terrain, world.terrain);
  copy.tiles.pop();
  assert.equal(createWorld(copy).terrain, null);
  for (const [x, z] of getCourseLine('summit-run')) {
    const road = sampleSurface(world, x, z, Infinity);
    assert.ok(road);
    assert.ok(road.y - sampleCourseTerrain(world.terrain, x, z) > 0.2);
  }
});

test('an upright car lands on the authored mountainside, rolls downhill and recovers later', () => {
  const world = createWorld(getCourse('summit-run', { includeRetired: true }));
  const car = spawnCar(world);
  const x = world.start.cx - 13, z = world.start.cz;
  const bank = sampleCourseTerrain(world.terrain, x, z);
  Object.assign(car, {
    x, z, y: bank + 2, yaw: -Math.PI / 2, vx: -3, vy: -2,
    grounded: false, wheelMask: 0, roadContact: false,
  });
  let touchdown = 0, recovery = 0;
  let lowest = Infinity, travel = 0, lastSpeed = 0;
  for (let tick = 1; tick <= 380; tick++) {
    stepCar(world, car, {}, tick);
    if (car.respawns) { recovery = tick; break; }
    if (car.onTerrain && !touchdown) touchdown = tick;
    lowest = Math.min(lowest, car.y);
    travel = Math.max(travel, x - car.x);
    lastSpeed = car.speed;
    for (const patch of WHEEL_PATCHES) {
      const p = wheelFootprint(car, patch.x, patch.z);
      const ground = sampleSupport(world, p.x, p.z, Infinity);
      assert.ok(p.y >= ground.y - 0.060, 'tyre stays within suspension travel');
    }
  }
  assert.ok(touchdown && recovery - touchdown >= 295 && recovery - touchdown <= 305);
  assert.ok(travel > 25 && lowest <= -14.8 && lastSpeed > 4);
  assert.equal(car.offRoadTime, 0);
  assert.equal(car.respawns, 1);
});

test('a roof-first landing slides along the solid hillside and leaves the hull above it', () => {
  const world = createWorld(getCourse('summit-run', { includeRetired: true }));
  const car = spawnCar(world);
  const x = world.start.cx - 13, z = world.start.cz;
  Object.assign(car, {
    x, z, y: sampleCourseTerrain(world.terrain, x, z) + 2,
    yaw: -Math.PI / 2, roll: Math.PI * 0.92, vx: -3, vy: -2,
    grounded: false, wheelMask: 0, roadContact: false,
  });
  for (let tick = 1; tick <= 150; tick++) {
    stepCar(world, car, {}, tick);
    for (const x of [-0.85, 0.85]) for (const z of [-1.98, 1.98]) {
      const roof = wheelFootprint(car, x, z, undefined, 1.05);
      const bank = sampleCourseTerrain(world.terrain, roof.x, roof.z);
      assert.ok(roof.y >= bank - 0.002);
    }
  }
  assert.equal(car.respawns, 0);
  assert.ok(car.x < x - 4 && car.offRoadTime > 2);
});

test('throttle stays live on the Palm Sprint shoulder and returning cancels roadside recovery', () => {
  const world = createWorld(getCourse('palm-sprint', { includeRetired: true }));
  const car = spawnCar(world);
  const x = world.start.cx - 7, z = world.start.cz + 3;
  Object.assign(car, {
    x, z, y: sampleCourseTerrain(world.terrain, x, z) + 0.05,
    yaw: Math.PI / 2, grounded: false, wheelMask: 0, roadContact: false,
  });
  for (let tick = 1; tick <= 29; tick++) stepCar(world, car, {}, tick);
  assert.ok(car.onTerrain && !car.roadContact && car.offRoadTime > 0.4);
  let crossing = 0;
  for (let tick = 30; tick <= 500; tick++) {
    const drive = car.x < world.start.cx - 1 && tick < 140;
    stepCar(world, car, drive ? { gas: 1 } : { brake: car.speed > 0.60 && car.vx > 0 ? 1 : 0 }, tick);
    if (car.roadContact && !crossing) crossing = tick;
  }
  assert.ok(crossing > 30 && crossing < 140);
  assert.ok(Math.abs(car.x - world.start.cx) < 3);
  assert.equal(car.wheelMask, 15);
  assert.equal(car.onTerrain, false);
  assert.equal(car.stalledTime, 0);
  assert.equal(car.offRoadTime, 0);
  assert.equal(car.respawns, 0);
});

test('a stopped car on the canyon floor recovers after a grace period', () => {
  const world = createWorld(getCourse('redrock-rally', { includeRetired: true }));
  const car = spawnCar(world);
  Object.assign(car, { x: -900, z: -900, y: -14.4, grounded: false, wheelMask: 0, roadContact: false });
  for (let tick = 1; tick <= 120; tick++) stepCar(world, car, {}, tick);
  assert.equal(car.onTerrain, true);
  assert.equal(car.respawns, 0);
  assert.equal(car.y, -15);
  for (let tick = 121; tick <= 180; tick++) stepCar(world, car, {}, tick);
  assert.equal(car.respawns, 1);
});
