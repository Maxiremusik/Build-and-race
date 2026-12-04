import test from 'node:test';
import assert from 'node:assert/strict';
import {
  WHEEL_PATCHES, createWorld, sampleSurface, spawnCar, stepCar, wheelFootprint,
} from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';
import { getCourse, getCourseLine } from '../shared/courses.js';
import { makeCourseDriver } from './support/course-driver.js';

const tile = (type, z, h = 0, rot = 0) => ({
  type, id: [type, z, h].join('-'), x: 0, z, h, rot,
});
const advance = (world, car, from, to) => {
  for (let tick = from; tick <= to; tick++) stepCar(world, car, {}, tick);
};

test('hanging two wheels off either side tips outward and falls even while the centre is on deck', () => {
  for (const rot of [0, 1, 2, 3]) {
    const w = createWorld({ tiles: [tile('straight', 0, 3, rot)] });
    for (const direction of [-1, 1]) {
      const car = spawnCar(w);
      const { yaw } = car, sin = Math.sin(yaw), cos = Math.cos(yaw);
      Object.assign(car, { x: 4.10 * direction * cos, z: -4.10 * direction * sin });
      assert.equal(sampleSurface(w, car.x, car.z).y, 9);
      stepCar(w, car, {}, 1);
      assert.equal(car.wheelMask, direction === -1 ? 12 : 3);
      assert.equal(unpackCar(packCar(car)).wheelMask, car.wheelMask);
      advance(w, car, 2, 22);
      assert.ok(car.roll * direction < -0.4);
      assert.ok(car.y < 8.65);
      const inside = wheelFootprint(car, -direction * 0.98, 1.25);
      const outside = wheelFootprint(car, direction * 0.98, 1.25);
      assert.ok(inside.y - outside.y > 0.6);
      advance(w, car, 23, 55);
      assert.equal(car.wheelMask, 0);
      assert.equal(car.grounded, false);
      assert.ok((car.x * cos - car.z * sin) * direction > 5);
      assert.ok(car.vy < -2 && car.y < 7.8);
    }
  }
});

test('three tyres support a stationary car; all four remain stable next to a straight edge', () => {
  const w = createWorld({ tiles: [tile('straight', 0, 2)] });
  for (const [x, yaw, expectedMask] of [[3.98, 0, 15], [3.8, Math.PI / 4, 7]]) {
    const car = spawnCar(w);
    Object.assign(car, { x, z: 0, yaw });
    advance(w, car, 1, 180);
    assert.equal(car.wheelMask, expectedMask);
    assert.equal(car.x, x);
    assert.ok(Math.abs(car.roll) < 0.001);
    assert.equal(car.y, 6);
  }
});

test('steering off an open edge on Tidal Viaduct and Midnight Express tips towards the missing wheels', () => {
  // Both locations are unguarded sections above open space. Reach them from the
  // normal starting grid, then keep a gentle steering input until the car falls.
  for (const [id, x, z] of [
    ['tidal-viaduct', 216, -60],
    ['midnight-express', 180, 180],
  ]) {
    for (const steer of [-0.2, 0.2]) {
      const world = createWorld(getCourse(id, { includeRetired: true }));
      const car = spawnCar(world);
      const drive = makeCourseDriver(getCourseLine(id));
      const masks = [];
      let deckHeight;
      let observedFall = false;
      for (
        let tick = 1;
        tick <= 240 * 60 && !car.finished && !car.respawns;
        tick++
      ) {
        if (deckHeight === undefined && Math.hypot(car.x - x, car.z - z) < 2)
          deckHeight = car.y;
        stepCar(world, car, deckHeight === undefined ? drive(car) : { steer }, tick);
        if (deckHeight === undefined) continue;
        if (masks.at(-1) !== car.wheelMask) masks.push(car.wheelMask);
        if (
          !car.grounded &&
          car.y < deckHeight - 1 &&
          car.roll * Math.sign(steer) > 0.3
        ) {
          observedFall = true;
          break;
        }
      }
      assert.ok(observedFall, id + ' should roll outward and drop by over a metre');
      // Right-hand wheels are bits 1 and 2. Check load transfers from three
      // wheels to the inboard pair before both axles leave the surface.
      const three = steer > 0 ? 13 : 7;
      const two = steer > 0 ? 12 : 3;
      assert.ok(
        masks.includes(three) && masks.indexOf(two) > masks.indexOf(three),
        JSON.stringify(masks),
      );
      assert.equal(masks.at(-1), 0);
      assert.equal(car.respawns, 0);
    }
  }
});

test('real ramp flight lands axle first, compresses once, and regains all four contact patches', () => {
  const world = createWorld({ tiles: [
    tile('start', 0), tile('jumpSmall', 1),
    ...Array.from({ length: 12 }, (_, i) => tile('landing', i + 3)),
  ] });
  const car = spawnCar(world);
  Object.assign(car, { x: 0, vz: 24 });
  let flightTicks = 0, landingTick = 0, stableTick = 0, maxY = 0, compressions = 0;
  let wasCompressing = false;
  for (let tick = 1; tick <= 180; tick++) {
    stepCar(world, car, { gas: car.z < 16 ? 0.4 : 0.1 }, tick);
    maxY = Math.max(maxY, car.y);
    if (car.z < 18) continue;
    if (!car.grounded && !landingTick) flightTicks++;
    if (car.grounded && flightTicks && !landingTick) {
      landingTick = tick;
      assert.ok(car.z > 30);
      assert.equal(car.wheelMask, 5, 'rear axle touches first');
    }
    if (!landingTick) continue;
    if (car.springVelocity < -0.005 && !wasCompressing) compressions++;
    wasCompressing = car.springVelocity < -0.005;
    for (const p of WHEEL_PATCHES) {
      const tyre = wheelFootprint(car, p.x, p.z);
      const floor = sampleSurface(world, tyre.x, tyre.z);
      if (floor) assert.ok(tyre.y >= floor.y - 0.056, 'suspension can resolve the contact');
    }
    const belly = wheelFootprint(car, 0, -1.90, undefined, 0.22 + car.spring);
    assert.ok(belly.y >= -0.012, 'chassis stays above road');
    if (!stableTick && car.wheelMask === 15 && Math.abs(car.spring) < 0.012)
      stableTick = tick;
  }
  assert.ok(maxY > 2.4 && flightTicks > 30);
  assert.ok(landingTick && stableTick > landingTick && stableTick - landingTick < 25);
  assert.equal(compressions, 1);
  assert.equal(car.respawns, 0);
});

test('swept landing catches a high drop on a ramp while leaving an overhead deck independent', () => {
  const w = createWorld({ tiles: [tile('up', 0), tile('straight', 0, 2)] });
  const car = spawnCar(w);
  Object.assign(car, { x: 0, z: 0, y: 5, vy: -31, wheelMask: 0, grounded: false });
  let firstHit = 0;
  for (let tick = 1; tick <= 80; tick++) {
    stepCar(w, car, {}, tick);
    assert.ok(car.y < 5.1, 'never snaps up to the overhead road');
    if (car.grounded && !firstHit) firstHit = tick;
  }
  assert.ok(firstHit > 2 && firstHit < 10);
  assert.equal(car.respawns, 0);
  assert.equal(car.wheelMask, 15);
  assert.ok(Math.abs(car.pitch + Math.atan(0.25)) < 0.004);
  assert.ok(Math.abs(car.y - 1.5) < 0.005);
  for (const p of WHEEL_PATCHES) {
    const tyre = wheelFootprint(car, p.x, p.z);
    const lower = sampleSurface(w, tyre.x, tyre.z, 3.1);
    assert.ok(Math.abs(tyre.y - lower.y) < 0.006);
  }
});
