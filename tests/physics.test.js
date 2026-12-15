import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeTrack, TILE_DEFS } from '../shared/tiles.js';
import {
  createWorld,
  spawnCar,
  stepCar,
  FinishRollout,
  collideCars,
  sampleSurface,
  obstaclePose,
  resetWorld,
  roadPatches,
} from '../shared/physics.js';

const tile = (type, x = 0, z = 0, h = 0, rot = 0) => ({
  id: type + '_' + x + '_' + z + '_' + h,
  type,
  x,
  z,
  h,
  rot,
});
const base = () => createWorld(makeTrack('coast'));
const drive = (world, car, input, steps, from = 1) => {
  for (let i = 0; i < steps; i++) stepCar(world, car, input, from + i);
  return car;
};

test('full throttle launches promptly and continues gaining speed with diminishing returns', () => {
  const world = createWorld({
    tiles: Array.from({ length: 49 }, (_, i) => tile(i ? 'straight' : 'start', 0, i - 24)),
  });
  const car = spawnCar(world);
  let lastSpeed = 0;
  let lastGain = Infinity;
  for (let second = 1; second <= 10; second++) {
    drive(world, car, { gas: 1 }, 60, 1 + (second - 1) * 60);
    const gain = car.speed - lastSpeed;
    assert.ok(gain > 0 && gain < lastGain, 'full-throttle gain at second ' + second);
    assert.ok(car.grounded && !car.respawns);
    if (second === 3) assert.ok(car.speed * 3.6 > 100);
    lastSpeed = car.speed;
    lastGain = gain;
  }
  assert.ok(car.speed * 3.6 > 200);
  for (const initial of [75, 150, 500]) {
    Object.assign(car, { z: 0, vz: initial });
    stepCar(world, car, { gas: 1 }, 601);
    assert.ok(car.vz > initial, 'forward acceleration remains positive at ' + initial + ' m/s');
  }
});

test('boost exit preserves momentum, lift and brakes slow the car, and reverse stays controllable', () => {
  const world = createWorld({
    tiles: Array.from({ length: 9 }, (_, i) => tile(i === 4 ? 'boost' : 'straight', 0, i - 4)),
  });
  const car = spawnCar(world);
  Object.assign(car, { x: 0, z: 5.8, vz: 60 });
  stepCar(world, car, { gas: 1 }, 1);
  const boosted = car.vz;
  assert.ok(car.z > 6 && boosted > 60.2);
  stepCar(world, car, { gas: 1 }, 2);
  assert.ok(car.vz > boosted && car.vz < boosted + 0.15);
  const powered = car.vz;
  drive(world, car, {}, 4, 3);
  const coasting = car.vz;
  assert.ok(coasting < powered);
  drive(world, car, { brake: 1 }, 4, 7);
  assert.ok(coasting - car.vz > 3 * (powered - coasting));
  Object.assign(car, { z: -15, vz: 0 });
  drive(world, car, { brake: 1 }, 120, 11);
  assert.ok(car.vz < -7 && car.vz >= -8);
});

test('rear axle tracks the direction of travel in ordinary bends and slides on the handbrake', () => {
  const tiles = [];
  for (let x = -1; x <= 1; x++)
    for (let z = -1; z <= 1; z++) tiles.push(tile('wide', x, z));
  const world = createWorld({ tiles });
  for (const handbrake of [false, true]) {
    const car = spawnCar(world);
    Object.assign(car, { x: 0, z: 0, vz: 22 });
    let slipAngle = 0;
    for (let tick = 1; tick <= 26; tick++) {
      stepCar(world, car, { steer: 0.65, handbrake }, tick);
      const along = car.vx * Math.sin(car.yaw) + car.vz * Math.cos(car.yaw);
      const across = car.vx * Math.cos(car.yaw) - car.vz * Math.sin(car.yaw);
      const rearSlip = across - 0.5 * along * Math.tan(car.steerAngle);
      slipAngle = Math.max(slipAngle, Math.abs(Math.atan2(rearSlip, along)));
    }
    assert.equal(car.handbraking, handbrake);
    assert.ok(handbrake ? slipAngle > 0.20 : slipAngle < 0.02, 'rear-axle slip ' + slipAngle);
    assert.ok(car.x < 0 && car.z > 0);
  }
});

test('a fast car cannot tunnel through a closed gate and scores a finish at its sub-tick time', () => {
  for (const centre of ['gate', 'finish']) {
    const world = createWorld({ tiles: [tile('straight', 0, -1), tile(centre), tile('straight', 0, 1)] });
    const car = spawnCar(world);
    Object.assign(car, { x: 0, z: -3, vz: 420 });
    stepCar(world, car, { gas: 1 }, 1);
    if (centre === 'gate') {
      assert.ok(car.z < -0.5 && car.vz <= 0);
    } else {
      assert.equal(car.finished, true);
      assert.ok(Math.abs(car.finishTick - 3 / 7) < 0.001);
    }
  }
});

test('all eight grid positions finish the default point-to-point track under power', () => {
  const world = base();
  for (let slot = 0; slot < 8; slot++) {
    const car = drive(world, spawnCar(world, slot), { gas: 1 }, 1200);
    assert.equal(car.checkpoint, 1);
    assert.equal(car.finished, true);
    assert.ok(car.finishTick > 100 && car.finishTick < 600);
    assert.equal(car.respawns, 0);
  }
});
test('finish rollout carries momentum through a rotated gate and leaves the scored run intact', () => {
  const world = createWorld({
    tiles: ['start', 'finish', 'trapdoor', 'straight', 'straight'].map((type, i) =>
      tile(type, i - 1, 0, 0, 1)),
  });
  const car = spawnCar(world);
  Object.assign(car, { x: -0.1, z: 0, vx: 25 });
  stepCar(world, car, { gas: 1 }, 10);
  assert.ok(car.finished && car.finishTick > 9 && car.finishTick < 10);
  assert.ok(car.vx > 24 && car.speed > 24);
  const crossing = { ...car };
  const rollout = new FinishRollout(world, car, 10);
  rollout.step();
  assert.ok(rollout.pose.x > car.x && rollout.pose.speed > 24);
  for (let i = 0; i < 180; i++) rollout.step();
  assert.ok(rollout.done && rollout.pose.x > 18);
  assert.equal(rollout.pose.speed, 0);
  assert.ok(rollout.pose.wheelTravel > car.wheelTravel + 18);
  assert.equal(rollout.pose.finishTick, car.finishTick);
  assert.deepEqual(Object.keys(world.obstacleTicks), []);
  stepCar(world, car, { gas: 1, respawn: true, restart: true }, 200);
  assert.deepEqual(car, crossing);
  const lateSpectator = new FinishRollout(world, car, 200);
  assert.deepEqual(lateSpectator.pose, rollout.pose);
  const training = new FinishRollout(world, car, 10, 0.2);
  for (let i = 0; i < 12; i++) training.step();
  assert.ok(training.done && training.pose.x > car.x && training.pose.x < 6);
  assert.equal(training.pose.finishTick, crossing.finishTick);
  assert.deepEqual(car, crossing);
});

test('a rollout hits a solid gate behind the finish without a respawn', () => {
  const world = createWorld({ tiles: [tile('start', 0, -1), tile('finish'), tile('gate', 0, 1)] });
  const car = spawnCar(world);
  Object.assign(car, { x: 0, z: -0.1, vz: 30 });
  stepCar(world, car, {}, 1);
  const rollout = new FinishRollout(world, car, 180);
  assert.ok(rollout.pose.hitTick > car.finishTick);
  assert.ok(rollout.pose.z > 6 && rollout.pose.z < 12);
  assert.equal(rollout.pose.respawns, 0);
  assert.equal(rollout.pose.speed, 0);
});

test('replaying timestamped inputs after restoring a snapshot matches the authority', () => {
  const world = base(),
    predicted = spawnCar(world, 0);
  drive(world, predicted, { gas: 1 }, 100);
  const restored = structuredClone(predicted);
  drive(world, predicted, { gas: 1, steer: 0.15, handbrake: true }, 40, 101);
  drive(base(), restored, { gas: 1, steer: 0.15, handbrake: true }, 40, 101);
  assert.deepEqual(restored, predicted);
});
test('gates reject reverse, out-of-order, above and outside crossings', () => {
  const world = base(),
    c = spawnCar(world);
  function attempt(z, vz, x = 0, y = 0) {
    Object.assign(c, {
      z,
      vz,
      x,
      y,
      grounded: false,
      finished: false,
      checkpoint: 0,
    });
    stepCar(world, c, {}, 1);
  }
  attempt(48.1, -16);
  assert.equal(c.checkpoint, 0);
  attempt(47.9, 16, 4.9);
  assert.equal(c.checkpoint, 0);
  attempt(47.9, 16, 0, 4);
  assert.equal(c.checkpoint, 0);
  attempt(83.9, 16);
  assert.equal(c.finished, false);
  attempt(47.9, 16);
  assert.equal(c.checkpoint, 1);
  drive(world, c, { respawn: true }, 90, 2);
  assert.equal(c.checkpoint, 1);
  assert.equal(c.respawns, 1);
  assert.ok(c.z >= 48 && c.z < 54);
});
test('ramp connects at the correct height, overhead roads remain independent', () => {
  const world = createWorld({
    tiles: [tile('up'), tile('bridge', 0, 1, 1), tile('straight', 0, 1)],
  });
  assert.equal(sampleSurface(world, 0, -6).y, 0);
  assert.equal(sampleSurface(world, 0, 0).y, 1.5);
  assert.equal(sampleSurface(world, 0, 6.1).y, 3);
  assert.equal(sampleSurface(world, 0, 12, 1).y, 0);
  assert.equal(sampleSurface(world, 0, 12, 4).y, 3);
});
test('jump lip launches; all cars recover when falling', () => {
  const world = createWorld({
    tiles: [
      tile('start'),
      tile('jumpLarge', 0, 1),
      tile('landing', 0, 3),
      tile('straight', 0, 4),
    ],
  });
  const car = spawnCar(world);
  car.vz = 27;
  let flight = false;
  for (let tick = 1; tick <= 200; tick++) {
    stepCar(world, car, { gas: 1 }, tick);
    if (car.z > 18 && car.y > 3 && !car.grounded) flight = true;
  }
  assert.ok(flight);
  car.y = -20;
  stepCar(world, car, {}, 201);
  assert.ok(car.respawns > 0);
  assert.equal(car.vz, 0);
});
test('modelled quads are finite and have traversable area for each tile', () => {
  for (const type of Object.keys(TILE_DEFS)) {
    const rec = tile(type);
    assert.ok(roadPatches(rec).length >= 1);
    assert.ok(
      roadPatches(rec)
        .flatMap((p) => p.points.flat())
        .every(Number.isFinite),
      type,
    );
    assert.ok(createWorld({ tiles: [rec] }).records[0].triangles.length >= 2);
  }
});
test('collapse plates use room-local activation ticks and reset for every start', () => {
  const trap = tile('trapdoor');
  const w = createWorld({ tiles: [trap] }),
    other = createWorld({ tiles: [trap] });
  const car = spawnCar(w);
  car.x = car.z = 0;
  stepCar(w, car, {}, 100);
  assert.equal(w.obstacleTicks[trap.id], 100);
  assert.equal(sampleSurface(w, 0, 0, 1, 180), null);
  assert.ok(sampleSurface(other, 0, 0, 1, 180));
  resetWorld(w);
  assert.deepEqual(obstaclePose(trap, 0, w), obstaclePose(trap, 0, other));
});
test('timed hazards have warning, active and inactive phases; active field respawns once', () => {
  const hazard = tile('hazard', 0, 1),
    w = createWorld({ tiles: [tile('start'), hazard] });
  const car = spawnCar(w);
  assert.ok(obstaclePose(hazard, 90, w)[0].warning);
  assert.ok(obstaclePose(hazard, 150, w)[0].active);
  car.z = 12;
  stepCar(w, car, {}, 150);
  assert.equal(car.respawns, 1);
  assert.ok(car.shieldUntil > 150);
  assert.ok(!obstaclePose(hazard, 220, w)[0].active);
});
test('car collisions share a fixed radius, respect spawn shields and separate overlapping cars', () => {
  const w = base(),
    a = spawnCar(w, 0),
    b = spawnCar(w, 0);
  b.shieldUntil = 9;
  collideCars([a, b], 5);
  assert.equal(a.x, b.x);
  collideCars([a, b], 10);
  assert.ok(Math.hypot(a.x - b.x, a.z - b.z) > 1.8);
});

test('right and left steer bend the trajectory towards the corresponding side of the driver', () => {
  const field = [];
  for (let x = -2; x <= 2; x++)
    for (let z = -2; z <= 2; z++) field.push(tile('platform', x, z));
  const world = createWorld({ tiles: field });
  for (const heading of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
    for (const input of [-1, 1]) {
      const car = spawnCar(world);
      Object.assign(car, {
        x: 0,
        z: 0,
        yaw: heading,
        vx: Math.sin(heading) * 12,
        vz: Math.cos(heading) * 12,
      });
      drive(world, car, { steer: input }, 32);
      const towardsRight =
        -car.x * Math.cos(heading) + car.z * Math.sin(heading);
      assert.ok(towardsRight * input > 0.7);
      assert.ok(car.steerAngle * input < 0);
      assert.ok(
        Math.abs(car.roll) < Math.PI / 50,
        'chassis lean < 3.6 degrees',
      );
      assert.ok(car.wheelTravel > 3);
    }
  }
});

test('turning the front wheels at rest leaves the chassis stationary; reverse turns around the rear axle', () => {
  const world = base(),
    car = spawnCar(world);
  const { x, z } = car;
  drive(world, car, { steer: 1 }, 24);
  assert.equal(car.x, x);
  assert.equal(car.z, z);
  assert.equal(car.yaw, 0);
  assert.ok(car.steerAngle < -0.5);
  assert.equal(car.wheelTravel, 0);
  drive(world, car, { steer: 1, brake: 1 }, 32, 25);
  assert.ok(car.yaw > 0 && car.wheelTravel < 0);
});

test('all five models show inner/outer front tyre lock and rolling wheels, with roll applied at the vehicle root', async () => {
  const { packCar, unpackCar } = await import('../shared/wire.js');
  const { Palette, removeBatch } = await import(
    '../client/graphics/primitives.js'
  );
  const { MODELS, makeCar, animateCar } = await import(
    '../client/graphics/cars.js'
  );
  const world = base(),
    car = spawnCar(world);
  drive(world, car, { gas: 1, steer: 1 }, 30);
  const state = unpackCar(packCar(car));
  assert.ok(Math.abs(state.steerAngle - car.steerAngle) <= 0.00051);
  assert.ok(Math.abs(state.wheelTravel - car.wheelTravel) <= 0.00051);
  const p = new Palette();
  for (const id of MODELS) {
    const rig = makeCar(p, id);
    animateCar(rig, state);
    const { wheels, chassis } = rig.userData;
    assert.equal(wheels.length, 4);
    const inner = wheels.find((w) => w.knuckle.name === 'front-right').knuckle;
    const outer = wheels.find((w) => w.knuckle.name === 'front-left').knuckle;
    assert.ok(inner.rotation.y < outer.rotation.y && outer.rotation.y < 0);
    assert.ok(
      wheels.filter((w) => !w.front).every((w) => w.knuckle.rotation.y === 0),
    );
    assert.ok(
      wheels.every(
        (w) => w.roller.rotation.x > 0 && w.knuckle.rotation.z === 0,
      ),
    );
    assert.equal(chassis.rotation.z, 0, 'physical roll is applied once by the renderer to the complete rig');
    removeBatch(rig);
  }
  p.dispose();
});
