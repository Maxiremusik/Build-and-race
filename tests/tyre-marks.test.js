import test from 'node:test';
import assert from 'node:assert/strict';
import { TyreMarks } from '../client/graphics/tyre-marks.js';
import { createWorld, spawnCar } from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';
import { dragTrack } from './support/drag-track.js';

const wheels = [-1, 1].flatMap((x) =>
  [-1.25, 1.25].map((z) => ({
    front: z > 0,
    knuckle: { position: { x, z } },
  })),
);
const world = createWorld(dragTrack());
function moving(extra) {
  return {
    ...spawnCar(world),
    x: 0,
    z: 2,
    y: 0,
    yaw: 0,
    vz: 30,
    speed: 30,
    grounded: true,
    wheelMask: 15,
    ...extra,
  };
}
function sample(trails, car, tick, source = world) {
  trails.beginFrame(tick);
  trails.sampleCar('driver', car, wheels, source, tick);
}
function pair(trails, car, tick, source = world) {
  sample(trails, car, tick, source);
  car.z += 0.5;
  sample(trails, car, tick + 1, source);
}

test('skid marks follow each supported rear tyre under braking or slip, locally and through a snapshot', () => {
  for (const extra of [
    { handbraking: true },
    { hardBraking: true },
    { vx: 8 },
  ]) {
    const trails = new TyreMarks();
    const car = unpackCar(packCar(moving(extra)));
    pair(trails, car, 1);
    assert.equal(trails.count, 2);
    assert.equal(trails.mesh.geometry.drawRange.count, 12);
    assert.ok(trails.positions.getX(1) < -0.8);
    assert.ok(trails.positions.getX(4) > 0.8);
    assert.ok(Math.abs(trails.positions.getY(0) - 0.024) < 0.001);
    trails.dispose();
  }
  for (const extra of [
    {},
    { ghost: true, hardBraking: true },
    { grounded: false, handbraking: true },
    { wheelMask: 10, hardBraking: true },
    { speed: 1, handbraking: true },
  ]) {
    const trails = new TyreMarks();
    pair(trails, moving(extra), 1);
    assert.equal(trails.count, 0);
    trails.dispose();
  }
  const traces = new TyreMarks();
  const car = unpackCar(packCar(moving({ wheelMask: 14, handbraking: true })));
  assert.equal(car.wheelMask, 14);
  pair(traces, car, 1);
  assert.equal(traces.count, 1);
  assert.ok(traces.positions.getX(0) > 0.8);
  traces.dispose();
});

test('a respawn, loss of road contact, teleport or a pause in samples interrupts the tyre ribbons', () => {
  const trails = new TyreMarks();
  const car = moving({ handbraking: true });
  pair(trails, car, 1);
  Object.assign(car, { z: 43, resetTick: 3, respawns: 1 });
  sample(trails, car, 3);
  assert.equal(trails.count, 2);
  car.grounded = false;
  sample(trails, car, 4);
  Object.assign(car, { grounded: true, z: 46 });
  sample(trails, car, 5);
  assert.equal(trails.count, 2);
  car.z += 2;
  sample(trails, car, 25);
  assert.equal(trails.count, 2);
  car.z += 9;
  sample(trails, car, 26);
  assert.equal(trails.count, 2);
  car.z += 0.5;
  sample(trails, car, 27);
  assert.equal(trails.count, 4);
  trails.beginFrame(1);
  assert.equal(trails.count, 0);
  assert.equal(trails.anchors.size, 0);
  trails.dispose();
});

test('ribbons follow a sloped deck, use a fixed geometry pool and expire in simulation time', () => {
  const rampWorld = createWorld({
    tiles: [
      { id: 'up', type: 'up', x: 0, z: 1, h: 0, rot: 0 },
      { id: 'below', type: 'straight', x: 0, z: 1, h: 0, rot: 0 },
    ],
  });
  const trails = new TyreMarks(8);
  const buffer = trails.positions.array;
  const car = moving({ z: 9, pitch: -Math.atan(0.25), handbraking: true });
  for (let i = 1; i <= 14; i++) {
    car.z += 0.5;
    car.y = (car.z - 6) * 0.25;
    sample(trails, car, i, rampWorld);
  }
  assert.equal(trails.count, 8);
  assert.equal(trails.mesh.geometry.drawRange.count, 48);
  assert.equal(trails.positions.array, buffer);
  for (let i = 0; i < 32; i++) {
    const roadY = (trails.positions.getZ(i) - 6) * 0.25;
    assert.ok(Math.abs(trails.positions.getY(i) - roadY - 0.024) < 0.001);
  }
  trails.beginFrame(2000);
  assert.ok(!trails.mesh.visible && trails.mesh.geometry.drawRange.count === 0);
  let released = 0;
  trails.mesh.geometry.addEventListener('dispose', () => released++);
  trails.mesh.material.addEventListener('dispose', () => released++);
  trails.dispose();
  assert.equal(released, 2);
});
