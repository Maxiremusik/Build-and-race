import test from 'node:test';
import assert from 'node:assert/strict';
import {
  CELL, WHEEL_PATCHES, createWorld, sampleSurface, spawnCar, stepCar, wheelFootprint,
} from '../shared/physics.js';
import { packCar, unpackCar } from '../shared/wire.js';

function driveSection({
  type = 'up', speed = 24, rotation = 0, descending = false, gap = false,
  continuingGrade = false, ridge = false,
} = {}) {
  const dx = [0, 1, 0, -1][rotation], dz = [1, 0, -1, 0][rotation];
  const downhill = type === 'down';
  const reverseTile = downhill !== descending && type !== 'straight';
  const slopeRotation = (rotation + (reverseTile ? 2 : 0)) % 4;
  const rise = type === 'straight' ? 0 : 1;
  const startLevel = descending ? rise : 0;
  const endLevel = descending ? 0 : rise;
  const tile = (kind, station, h, rot = rotation) => ({
    type: kind, id: String(station), x: dx * station, z: dz * station, h, rot,
  });
  const section = [
    tile('start', 0, startLevel), tile(type, 1, downhill ? 1 : 0, slopeRotation),
  ];
  if (continuingGrade) section.push(tile(type, 2, endLevel, slopeRotation));
  if (ridge) section.push(tile('down', 2, endLevel));
  const flatStart = 2 + Number(gap || continuingGrade || ridge);
  for (let station = flatStart; station <= 12; station++)
    section.push(tile('straight', station, endLevel + Number(continuingGrade) - Number(ridge)));

  const world = createWorld({ tiles: section });
  const car = spawnCar(world);
  Object.assign(car, { x: 4 * dx, z: 4 * dz, vx: speed * dx, vz: speed * dz });
  const input = { gas: speed < 10 ? 0.10 : 0.09 };
  const frames = [];
  for (let tick = 1; tick < 1200 && !car.respawns; tick++) {
    stepCar(world, car, input, tick);
    const station = car.x * dx + car.z * dz;
    const clearance = WHEEL_PATCHES.map(patch => {
      const tyre = wheelFootprint(car, patch.x, patch.z);
      const road = sampleSurface(world, tyre.x, tyre.z);
      return road ? tyre.y - road.y : Infinity;
    });
    frames.push({ tick, station, lowest: Math.min(...clearance), ...car });
    if (station >= 6 * CELL) break;
  }
  assert.equal(car.respawns, 0);
  assert.ok(frames.at(-1).station >= 6 * CELL);
  return { frames, world, input };
}

function flight(frames) {
  const start = frames.findIndex(frame => !frame.grounded);
  assert.ok(start >= 0, 'all tyres should leave the upper lip');
  const landing = frames.findIndex((frame, i) => i > start && frame.grounded);
  assert.ok(landing > start, 'the tyres should regain contact');
  assert.ok(frames.slice(landing).every(frame => frame.grounded), 'one flight without bouncing');
  const stable = frames.findIndex((frame, i) => i >= landing &&
    frame.wheelMask === 15 && Math.abs(frame.spring) < 0.015);
  assert.ok(stable >= landing && stable - landing < 30, 'suspension settles after touchdown');
  assert.ok(frames.slice(landing).every(frame => frame.lowest >= -0.056),
    'no tyre sinks below its allowed compression');
  const airborne = frames.slice(start, landing);
  assert.ok(airborne.every(frame => frame.wheelMask === 0));
  return { start: frames[start], landing: frames[landing], airborne };
}

test('a full-width ordinary uphill releases at its high end in all four grid directions', () => {
  for (const rotation of [0, 1, 2, 3]) {
    for (const type of ['up', 'down', 'crest', 'dip']) {
      const { frames } = driveSection({ rotation, type });
      const { start, airborne } = flight(frames);
      assert.ok(start.station > 18 && start.station < 20);
      const clearance = Math.max(...airborne.map(frame => frame.lowest));
      assert.ok(clearance > 0.05 && clearance < 0.60, type + ' clearly clears the asphalt');
      assert.ok(airborne.length >= 8 && airborne.length <= 32);
    }
  }
});

test('crest lift grows with approach speed, stays bounded and does not catch on tile seams', () => {
  const heights = [15, 24, 36, 60].map(speed => {
    const { airborne } = flight(driveSection({ speed }).frames);
    return Math.max(...airborne.map(frame => frame.lowest));
  });
  assert.ok(heights[0] < heights[1] && heights[1] < heights[2]);
  assert.ok(heights[3] < 0.65);
  for (const options of [{ speed: 8 }, { type: 'straight' }, { type: 'down', descending: true }]) {
    const { frames } = driveSection(options);
    assert.ok(frames.filter(frame => frame.station > 18).every(frame => frame.grounded),
      JSON.stringify(options));
  }
  const continuing = flight(driveSection({ continuingGrade: true }).frames);
  assert.ok(continuing.start.station > 30, 'equal adjacent grades remain connected');
});

test('a plain uphill ending in open air naturally clears a gap and lands on the far deck', () => {
  const { start, airborne, landing } = flight(driveSection({ gap: true }).frames);
  assert.ok(start.station > 18 && start.station < 20);
  assert.ok(airborne.length >= 25 && landing.station >= 29);
  assert.ok(airborne.some(frame => frame.y > 3.6 && frame.vy > 0),
    'vertical momentum persists beyond the open lip');
});

test('level pavement releases onto a descending grade in all directions, including reversed grade pieces', () => {
  for (const rotation of [0, 1, 2, 3]) {
    for (const type of ['up', 'down', 'crest', 'dip']) {
      const options = { rotation, type, descending: true };
      const { frames } = driveSection(options);
      const { start, airborne, landing } = flight(frames);
      assert.ok(start.station >= 6 && start.station < 8, 'launch at the upper end of the descent');
      assert.ok(start.vy <= 0, 'level pavement does not kick the chassis upwards');
      assert.ok(airborne.length >= 8 && airborne.length < 42);
      const clearance = Math.max(...airborne.map(frame => frame.lowest));
      assert.ok(clearance > 0.1 && clearance < 0.9, type + ' tyre clearance: ' + clearance);
      assert.ok(landing.station < 24);
      assert.ok(driveSection({ ...options, speed: 8 }).frames.every(frame => frame.grounded));
    }
  }
});

test('a rounded descent at moderate pace follows its curvature, while a sharp ridge unloads', () => {
  assert.ok(driveSection({ type: 'crest', speed: 15, descending: true }).frames.every(f => f.grounded));
  const { start, landing, airborne } = flight(driveSection({ ridge: true }).frames);
  assert.ok(start.station > 18 && start.station < 20);
  assert.ok(landing.station < 32);
  assert.ok(airborne.length >= 12);
});

for (const descending of [false, true])
test('a quantized network snapshot reproduces ' + (descending ? 'descending' : 'ascending') +
    ' crest release and landing during input replay', () => {
  const { frames, world, input } = driveSection({ rotation: 1, descending });
  const { start, landing } = flight(frames);
  for (const fromTick of [start.tick - 2, start.tick + 3]) {
    const predicted = unpackCar(packCar(frames[fromTick - 1]));
    for (let tick = fromTick + 1; tick <= landing.tick + 10; tick++) {
      stepCar(world, predicted, input, tick);
      const reference = frames[tick - 1];
      assert.equal(predicted.wheelMask, reference.wheelMask);
      assert.ok(Math.hypot(predicted.x - reference.x, predicted.y - reference.y,
        predicted.z - reference.z) < 0.01, 'quantized prediction stays within one centimetre');
    }
  }
});
