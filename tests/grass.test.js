import test from 'node:test';
import assert from 'node:assert/strict';
import { getCourse } from '../shared/courses.js';
import { createWorld, landscapeSurface, spawnCar, stepCar } from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';

const gas = { gas: 1 };
const grassLimit = 42 / 3.6;

// A level coastal verge alongside a 10 m road isolates tyre friction from
// gravity, irregular shoulders, boost tiles and automatically generated scenery.
function levelVerge(type = 'straight', vegetation = 255, height = -0.015) {
  const tiles = Array.from({ length: 24 }, (_, z) => ({
    id: 't' + z, type: z === 0 ? 'start' : type, x: 0, z, h: 0, rot: 0,
  }));
  const world = createWorld({ schema: 1, theme: 'coast', name: 'Messgerade', tiles });
  const w = 48, h = 90, cells = w * h;
  world.terrain = {
    w, h, step: 4, x0: -80, z0: -40, base: -12,
    heights: new Float32Array(cells).fill(height),
    grass: new Uint8Array(cells).fill(vegetation),
  };
  return world;
}

function position(world, x, z = 12, yaw = 0, speed = 0) {
  const car = spawnCar(world);
  Object.assign(car, { x, y: 0, z, yaw });
  stepCar(world, car, {}, 0);
  car.vx = Math.sin(yaw) * speed;
  car.vz = Math.cos(yaw) * speed;
  return car;
}

function advance(world, car, first, last, input = gas) {
  for (let tick = first; tick <= last; tick++) stepCar(world, car, input, tick);
  assert.equal(car.respawns, 0);
}

test('four grass tyres accelerate at about a third of road pace and reach a lower top speed', () => {
  const world = levelVerge(), grass = position(world, 10), road = position(world, 0);
  assert.equal(grass.grassWheels, 4);
  assert.equal(road.grassWheels, 0);
  advance(world, grass, 1, 120);
  advance(world, road, 1, 120);
  const ratio = grass.speed / road.speed;
  assert.ok(ratio > 0.23 && ratio < 0.43, 'grass/road speed after 2 s: ' + ratio);
  assert.ok(road.speed > 22 && road.speed < 23, 'reference asphalt launch');
  advance(world, grass, 121, 285);
  advance(world, road, 121, 285);
  assert.ok(grass.speed > grassLimit * 0.85 && grass.speed <= grassLimit + 0.08);
  assert.ok(road.speed > grassLimit * 3);
});

test('straddling either edge is slower than asphalt with either centre position', () => {
  const world = levelVerge(), full = position(world, 10), road = position(world, 0);
  advance(world, full, 1, 120);
  advance(world, road, 1, 120);
  for (const x of [-5.3, -4.7, 4.7, 5.3]) {
    const car = position(world, x);
    advance(world, car, 1, 120);
    assert.equal(car.wheelMask, 15);
    assert.equal(car.grassWheels, 2, 'grass tyre count at x=' + x);
    assert.ok(car.speed > full.speed + 1 && car.speed < road.speed - 1, 'mixed grip at x=' + x);
  }
});

test('entering grass at racing speed sheds momentum progressively even at full throttle', () => {
  const world = levelVerge(), car = position(world, 0, 0, 0.2, 50);
  let entered = 0, mixed = false;
  for (let tick = 1; tick <= 300; tick++) {
    const before = car.speed;
    stepCar(world, car, gas, tick);
    assert.equal(car.respawns, 0);
    mixed ||= car.grassWheels === 2;
    if (!entered && car.grassWheels === 4) entered = tick;
    if (tick > 1)
      assert.ok(car.speed >= before - 5, 'one tick must not snap incoming speed to the grass cap');
    if (entered && tick === entered + 210) break;
  }
  assert.ok(entered && mixed, 'continuous drive from asphalt through the shoulder');
  assert.ok(car.speed <= grassLimit + 0.25 && car.speed > grassLimit * 0.85);
});

test('on returning to asphalt all four tyres regain road acceleration and cancel recovery', () => {
  const world = levelVerge(), car = position(world, 9, 12, -0.26, grassLimit);
  let mixed = false, onRoadAt = 0;
  for (let tick = 1; tick <= 260; tick++) {
    stepCar(world, car, gas, tick);
    assert.equal(car.respawns, 0);
    mixed ||= car.grassWheels === 2;
    if (car.grassWheels === 0 && car.roadContact && !onRoadAt) onRoadAt = tick;
    if (onRoadAt && tick === onRoadAt + 28) break;
  }
  assert.ok(mixed && onRoadAt);
  assert.equal(car.grassWheels, 0);
  assert.equal(car.offRoadTime, 0);
  assert.ok(car.speed > grassLimit + 3);
});

test('airborne wheels above grass or beside an elevated deck do not engage the grass limiter', () => {
  const world = levelVerge('straight', 255, -4);
  const airborne = position(world, 10);
  Object.assign(airborne, { y: 6, vy: 0, vz: 32, grounded: false, wheelMask: 0 });
  advance(world, airborne, 1, 42);
  assert.equal(airborne.grassWheels, 0);
  assert.equal(airborne.grounded, false);
  assert.ok(Math.abs(airborne.vz - 32) < 1e-6);
  const edge = position(world, 4.6, 12, 0, 24);
  stepCar(world, edge, gas, 1);
  assert.notEqual(edge.wheelMask, 15);
  assert.equal(edge.grassWheels, 0);
});

test('grass tags match an actual coastal verge and exclude other materials and gravel tiles', () => {
  const coast = createWorld(getCourse('tidal-viaduct', { includeRetired: true }));
  const dry = createWorld(getCourse('summit-run', { includeRetired: true }));
  for (const [world, expected] of [[coast, 4], [dry, 0]]) {
    const car = spawnCar(world);
    car.x = world.start.cx - 8;
    car.z = world.start.cz + 3;
    car.y = landscapeSurface(world, car.x, car.z).y;
    advance(world, car, 1, 30, {});
    assert.ok(car.onTerrain && !car.roadContact);
    assert.equal(car.grassWheels, expected);
  }
  const sand = levelVerge('gravel', 0);
  const bare = position(sand, 10), gravel = position(sand, 0);
  advance(sand, bare, 1, 160);
  advance(sand, gravel, 1, 160);
  assert.equal(bare.grassWheels, 0);
  assert.equal(gravel.grassWheels, 0);
  assert.ok(bare.speed > grassLimit + 2 && gravel.speed > grassLimit + 2);
});

test('the same next inputs reproduce grass entry after a quantized mixed-contact snapshot', () => {
  const world = levelVerge(), server = position(world, 4.7, 12, 0.09, 21);
  advance(world, server, 1, 3);
  assert.equal(server.grassWheels, 2);
  const predicted = unpackCar(packCar(server));
  assert.equal(predicted.grassWheels, server.grassWheels);
  for (let tick = 4; tick <= 100; tick++) {
    stepCar(world, server, gas, tick);
    stepCar(world, predicted, gas, tick);
    assert.equal(predicted.grassWheels, server.grassWheels);
    assert.ok(Math.abs(predicted.speed - server.speed) < 0.03);
    assert.ok(Math.hypot(predicted.x - server.x, predicted.z - server.z) < 0.03);
  }
  assert.equal(server.grassWheels, 4);
});
