import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import test from 'node:test';
import { COURSES, getCourse, getCourseLine, getCourseSectors } from '../shared/courses.js';
import { CAR_NAMES } from '../shared/rules.js';
import { TILE_DEFS } from '../shared/tiles.js';
import { createWorld, DOUBLE_RESET_TICKS, spawnCar } from '../shared/physics.js';
import { approachingBend, createTipWindow, driveHint, firstBend, gateDirection, resetHint } from '../client/guidance.js';
import { driver, selectDriver } from '../client/driver.js';
import { errorText, raceGoal, resolveLanguage, tr } from '../client/i18n.js';
import { english } from '../client/messages.js';
import { DriveInput } from '../client/input.js';
import { dragTrack } from './support/drag-track.js';

test('explicit choice, SDK, browser, English, in that order', () => {
  assert.equal(resolveLanguage('de', 'en-US', 'en-GB'), 'de');
  assert.equal(resolveLanguage('auto', 'en_GB', 'de'), 'en');
  assert.equal(resolveLanguage(null, 'zz', 'de-AT'), 'de');
  assert.equal(resolveLanguage(null, '', 'fr-FR'), 'en');
  assert.equal(errorText('Raum nicht gefunden'), 'Room not found');
  assert.equal(errorText('Einstellung ausserhalb des erlaubten Bereichs: raceTime'), 'Setting out of range: raceTime');
  assert.equal(errorText('NetworkError when attempting to fetch resource.'), 'No connection.');
  assert.equal(errorText('Belegt oder geschützt: Collider und Fahrraum überlappen.'),
    'There isn’t enough space here. Choose another cell or change the height.');
});

test('translations cover literal calls, shared course metadata, tile catalog and server failures', () => {
  const keys = new Set();
  for (const path of readdirSync('client', { recursive: true })) {
    if (!/\.[jt]s$/.test(path)) continue;
    const source = readFileSync('client/' + path, 'utf8');
    for (const [, key] of source.matchAll(/\btr\('([^']+)'\)/g))
      keys.add(key.replaceAll('\\n', '\n'));
  }
  for (const name of Object.values(CAR_NAMES)) keys.add(name);
  for (const { name, category } of Object.values(TILE_DEFS)) {
    keys.add(name);
    keys.add(category);
  }
  for (const course of COURSES) {
    keys.add(course.description);
    keys.add(course.difficulty);
    for (const { name } of getCourseSectors(course.id)) keys.add(name);
  }
  for (const path of ['shared/tiles', 'shared/rules', 'server/community', 'server/index', 'server/moderation', 'server/store',
    'server/json-api', 'server/leaderboard', 'server/replay-worker', 'server/replay-trace']) {
    const source = readFileSync(path + '.js', 'utf8');
    for (const [, key] of source.matchAll(/(?:fail\(|problem\(\d+, |refuse\(|error: |throw Error\()\s*'([^']+)'/g))
      keys.add(key);
  }
  assert.deepEqual([...keys].filter(key => !english[key]?.trim()), []);
});

test('guidance follows actual bindings and the reset interval without touching car state', () => {
  const input = Object.create(DriveInput.prototype);
  input.settings = { bindings: { gas: 'KeyI', left: 'ArrowLeft', brake: 'Space', respawn: 'KeyP' } };
  const car = spawnCar(createWorld(dragTrack()));
  const context = { car, input };
  const start = { ...context, initial: true };
  assert.deepEqual(driveHint(start), ['start', 'Hold I to accelerate. Steer with ← and D.']);
  assert.match(driveHint({ ...start, touch: true })[1], /Hold GAS.*pad on the left/);
  input.settings.gasAuto = input.settings.controlsLeftHanded = true;
  assert.match(driveHint(start)[1], /automatically.*← and D/);
  assert.match(driveHint({ ...start, touch: true })[1], /automatically.*pad on the right/);
  assert.deepEqual(driveHint({ ...context, idle: 250 }), ['', '']);
  assert.deepEqual(driveHint({ ...context, brake: true }), ['brake', 'Press Space to brake before the turn.']);
  assert.match(driveHint({ ...context, car: { ...car, offRoadTime: 1 } })[1], /Use P to return to the start/);
  assert.match(driveHint({ ...context, car: { ...car, checkpoint: 1, invertedTime: 1 } })[1], /Use P to return to the last checkpoint/);
  assert.match(driveHint({ ...context, direction: { passed: true }, gate: 2 })[1], /drive through checkpoint 2/);
  assert.match(driveHint({ ...context, direction: { passed: true }, gate: null })[1], /finish line/);
  assert.match(driveHint({ ...context, direction: { passed: false } })[1], /Turn around/);
  for (const event of [{ lastCheckpointTick: 30 }, { resetTick: 30 }, { airTime: 1 }])
    assert.deepEqual(driveHint({ ...context, car: { ...car, checkpoint: 1, ...event }, tick: 31 }), ['', '']);
  const checkpoint = { ...car, checkpoint: 1, lastCheckpointResetTick: 100 };
  assert.match(resetHint(checkpoint, 100 + DOUBLE_RESET_TICKS, 'P'), /Press P again/);
  assert.match(resetHint(checkpoint, 101 + DOUBLE_RESET_TICKS, 'P'), /last checkpoint.*twice within 1.2 seconds/);
  assert.equal(tr('Neustart'), 'Restart');
});

test('a tip gets one continuous reading window, even across a pause, reset or new race', () => {
  selectDriver(null);
  const show = createTipWindow(driver);
  assert.ok(show('start', 100));
  assert.ok(show('start', 7099));
  assert.ok(!show('start', 7100));
  assert.ok(!show('start', 20000));
  assert.ok(show('brake', 20100));
  assert.ok(!show('brake', 24100));
  assert.ok(show('reset', 25000));
  assert.ok(!show('', 25100));
  assert.ok(!show('reset', 25200));
  assert.ok(show('direction', 25300));
  const nextRace = createTipWindow(driver);
  for (const kind of ['start', 'brake', 'reset', 'direction']) assert.ok(!nextRace(kind, 30000));
  selectDriver(null);
});

test('brake before the first tight bend on Palm Sprint, and only near a custom turn ahead', () => {
  const line = getCourseLine('palm-sprint'), metres = [0];
  line.slice(1).forEach(([x, z], i) => metres.push(metres[i] + Math.hypot(x - line[i][0], z - line[i][1])));
  const bend = firstBend(line, metres);
  assert.ok(bend > 350 && bend < 450);
  const map = { line, firstBend: bend, location: { distance: bend - 42 } };
  assert.ok(approachingBend({ speed: 22 }, map));
  assert.ok(!approachingBend({ speed: 3 }, map));
  const track = { tiles: [{ type: 'curve90', x: 0, z: 4, rot: 0 }] };
  assert.ok(approachingBend({ speed: 20, x: 0, z: 0, yaw: 0 }, { line: [] }, track));
  assert.ok(!approachingBend({ speed: 20, x: 0, z: 0, yaw: Math.PI }, { line: [] }, track));
});

test('return direction for missed gates and wrong-way driving clears after correction', () => {
  for (const track of [dragTrack(), getCourse('palm-sprint')]) {
    const gate = createWorld(track).checkpoints[0];
    const car = { x: gate.cx, y: gate.cy, z: gate.cz + 5, yaw: 0 };
    const location = track.name === 'Palm Sprint' ? { yaw: 0, atEnd: true } : null;
    assert.deepEqual(gateDirection(car, gate, location), { passed: true, arrow: '↓' });
    car.yaw -= 4 * Math.PI;
    assert.equal(gateDirection(car, gate, location).arrow, '↓');
    car.z -= 15;
    assert.equal(gateDirection(car, gate, location, true), null);
    car.yaw = Math.PI;
    assert.equal(gateDirection(car, gate, location).arrow, '↓');
  }
  const world = createWorld(dragTrack());
  const turned = { ...spawnCar(world), yaw: Math.PI };
  assert.equal(gateDirection(turned, world.finish, null, false, world.start).arrow, '↓');
  assert.equal(raceGoal(dragTrack()), 'Race the clock · 1 Checkpoint');
  assert.equal(raceGoal(getCourse('palm-sprint')), 'Race the clock · 4 Checkpoints');
});
