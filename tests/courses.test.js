import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import {
  COURSES,
  getCourse,
  getCourseLine,
  getCourseSectors,
  getCourseBranches,
} from '../shared/courses.js';
import { TILE_DEFS, editTrack, validateTrack } from '../shared/tiles.js';
import {
  createWorld, sampleSurface, spawnCar, stepCar, wheelFootprint, WHEEL_PATCHES,
} from '../shared/physics.js';
import { makeCourseDriver } from './support/course-driver.js';

const folder = new URL('../examples/', import.meta.url);
test('all eight courses are listed in order and match their editable examples', () => {
  assert.deepEqual(COURSES.map(({ id }) => id), [
    'skyport-rush', 'caldera-rift', 'palm-sprint', 'tidal-viaduct', 'neon-switchback',
    'midnight-express', 'redrock-rally', 'summit-run',
  ]);
  assert.deepEqual(
    readdirSync(folder)
      .filter((x) => x.endsWith('.json'))
      .sort(),
    COURSES.map((c) => c.id + '.json').sort(),
  );
  for (const course of COURSES) {
    const track = getCourse(course.id);
    assert.deepEqual(
      track,
      JSON.parse(readFileSync(new URL(course.id + '.json', folder), 'utf8')),
    );
    assert.ok(validateTrack(track).ok);
    assert.equal(getCourseSectors(course.id).length, 4);
    track.tiles.pop();
    assert.notDeepEqual(track, getCourse(course.id));
  }
});

test('only Skyport Rush is featured and its bends are gentler than Caldera Rift', () => {
  const [skyport, caldera] = COURSES;
  assert.deepEqual(COURSES.filter((course) => course.isNew), [skyport]);
  assert.equal(skyport.difficulty, 'Schwer');
  const types = getCourse(skyport.id).tiles.map(tile => tile.type);
  for (const type of ['jumpSmall', 'landing', 'bridge', 'essesLeft', 'boost'])
    assert.ok(types.includes(type), type);
  assert.ok(!types.includes('gate') && !types.includes('fan'));
  const hairpins = id => getCourse(id).tiles.filter(tile => tile.type === 'curve90').length;
  assert.ok(hairpins(skyport.id) < hairpins(caldera.id));
});

test('Caldera Rift remains the longest course with its full set of obstacles', () => {
  const caldera = COURSES.find(course => course.id === 'caldera-rift');
  const originals = COURSES.filter(course => course !== caldera);
  assert.equal(caldera.difficulty, 'Extrem schwierig');
  assert.ok(originals.every((course) => course.length < caldera.length));
  const types = new Set(getCourse(caldera.id).tiles.map((tile) => tile.type));
  for (const type of ['tunnel', 'jumpSmall', 'landing', 'fan', 'gate', 'gravel', 'curve90'])
    assert.ok(types.has(type), type);
});

test('new swept road tiles reserve the entire rotated footprint and retain legal adjacent joins', () => {
  for (const type of ['grandLeft', 'grandRight', 'sweepLeft', 'sweepRight'])
    for (let rot = 0; rot < 4; rot++) {
      const base = {
        schema: 1,
        name: 'Kurventest',
        theme: 'coast',
        tiles: [{ id: 'test', type, x: 0, z: 0, h: 0, rot }],
      };
      const forward = [
        [0, 1],
        [1, 0],
        [0, -1],
        [-1, 0],
      ][rot];
      const side = TILE_DEFS[type].sideSpan,
        [dx, dz] = forward;
      const exitX = dx * Math.abs(side) + dz * side,
        exitZ = dz * Math.abs(side) - dx * side;
      const place = (x, z) =>
        editTrack(base, {
          kind: 'place',
          tile: {
            type: 'wide',
            x,
            z,
            h: 0,
            rot: (rot + Math.sign(side) + 4) % 4,
          },
        });
      assert.equal(place(exitX, exitZ).ok, false);
      assert.ok(
        place(exitX + dz * Math.sign(side), exitZ - dx * Math.sign(side)).ok,
      );
      assert.ok(place(-dx, -dz).ok);
    }
});

for (const course of COURSES) {
  const variants = getCourseBranches(course.id).length
    ? ['main', 'shortcut']
    : ['main'];
  for (const variant of variants)
    test(
      course.name +
        ' ' +
        variant +
        ' is driveable from all eight slots using only inputs',
      () => {
        for (let slot = 0; slot < 8; slot++) {
          const world = createWorld(getCourse(course.id)),
            car = spawnCar(world, slot);
          const drive = makeCourseDriver(getCourseLine(course.id, variant));
          for (
            let tick = 1;
            tick <= 240 * 60 && !car.finished && car.respawns === 0;
            tick++
          )
            stepCar(world, car, drive(car), tick);
          assert.ok(
            car.finished,
            course.name + ', ' + variant + ', slot ' + slot,
          );
          assert.equal(car.checkpoint, course.checkpoints);
          assert.equal(car.respawns, 0);
        }
      },
    );
}

test('Midnight Express continues accelerating after its opening boost and can brake for the rest of the course', () => {
  const id = 'midnight-express';
  const world = createWorld(getCourse(id));
  const car = spawnCar(world);
  const drive = makeCourseDriver(getCourseLine(id));
  const start = { x: car.x, z: car.z, yaw: car.yaw };
  const stations = [100, 180, 270];
  const speeds = [];
  for (let tick = 1; tick <= 240 * 60 && !car.finished && !car.respawns; tick++) {
    const distance = (car.x - start.x) * Math.sin(start.yaw)
      + (car.z - start.z) * Math.cos(start.yaw);
    const input = drive(car);
    if (speeds.length < stations.length && distance >= stations[speeds.length]) {
      speeds.push(car.speed);
    }
    if (speeds.length < stations.length) {
      input.gas = 1;
      input.brake = 0;
    }
    stepCar(world, car, input, tick);
  }
  assert.equal(speeds.length, 3);
  assert.ok(speeds[1] > speeds[0] && speeds[2] > speeds[1], 'continued speed gain on tarmac');
  assert.ok(speeds[2] > 36, 'exceeds the former 36 m/s road cap');
  assert.equal(car.finished, true);
  assert.equal(car.checkpoint, 4);
  assert.equal(car.respawns, 0);
});

test('both fast opening climbs on Summit Run lift all four tyres and settle on the following deck', () => {
  const id = 'summit-run';
  const world = createWorld(getCourse(id));
  const car = spawnCar(world);
  const drive = makeCourseDriver(getCourseLine(id));
  const attempts = [];
  let climb, previousRoad;
  for (let tick = 1; tick <= 2400 && attempts.length < 2; tick++) {
    stepCar(world, car, drive(car), tick);
    const road = sampleSurface(world, car.x, car.z, car.y + 0.5, tick)?.tile;
    if (road?.type === 'up') {
      if (!climb) climb = { airTicks: 0, peakGap: 0, exitTick: 0, landed: false };
    } else if (climb && previousRoad?.type === 'up') {
      climb.exitTick = tick;
    }
    previousRoad = road;
    if (!climb?.exitTick) continue;
    if (!car.wheelMask) {
      climb.airTicks++;
      const gaps = WHEEL_PATCHES.map(({ x, z }) => {
        const foot = wheelFootprint(car, x, z);
        const deck = sampleSurface(world, foot.x, foot.z, foot.y + 0.5, tick);
        return deck ? foot.y - deck.y : 0;
      });
      climb.peakGap = Math.max(climb.peakGap, Math.min(...gaps));
    } else if (climb.airTicks && car.wheelMask === 15) {
      climb.landed = true;
    }
    if (climb.landed || tick - climb.exitTick > 60) {
      attempts.push(climb);
      climb = undefined;
    }
  }
  assert.equal(attempts.length, 2);
  for (const { airTicks, peakGap, landed } of attempts) {
    assert.ok(airTicks >= 4 && airTicks < 45, 'brief flight at racing speed');
    assert.ok(peakGap > 0.02 && peakGap < 0.8, 'small clearance above a continuous deck');
    assert.ok(landed, 'returns to the course on four tyres');
  }
  assert.equal(car.respawns, 0);
});
