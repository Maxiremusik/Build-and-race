import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addPlayer,
  command,
  createGame,
  finish,
  publicGame,
  seriesComplete,
  setConnected,
  standings,
  tickGame,
} from '../shared/rules.js';
import { COURSES, getCourse } from '../shared/courses.js';
import { makeTrack, versionOf } from '../shared/tiles.js';

const courseIds = COURSES.map((c) => c.id);
function lobby(settings = {}, size = 2, custom) {
  const game = createGame({ online: size > 1, ...settings }, custom);
  for (let i = 0; i < size; i++)
    assert.ok(addPlayer(game, { id: 'p' + i, name: 'Fahrer ' + i }).ok);
  return game;
}
function start(game) {
  assert.ok(command(game, game.hostId, { kind: 'start' }, 10).ok);
  assert.equal(game.phase, 'countdown');
}
function heat(game, order) {
  tickGame(game, game.deadline);
  const started = game.phaseAt;
  assert.equal(game.phase, 'race');
  for (const [index, id] of order.entries())
    assert.ok(finish(game, id, started + index + 1).ok);
  if (game.phase === 'race') tickGame(game, game.deadline);
  assert.equal(game.phase, 'results');
}
function advance(game) {
  assert.ok(
    command(game, game.hostId, { kind: 'next' }, game.phaseAt + 0.1).ok,
  );
}

test('one race goes directly through countdown, ordered results and final', () => {
  const game = lobby({ mapId: courseIds[0] });
  start(game);
  assert.deepEqual(game.schedule, [courseIds[0]]);
  assert.equal(game.settings.rounds, 1);
  assert.equal(game.round, 1);
  assert.equal(game.deadline, 13);
  tickGame(game, 12.99);
  assert.equal(game.phase, 'countdown');
  assert.equal(finish(game, 'p0', 12).ok, false);
  const before = JSON.stringify(game.track);
  assert.equal(command(game, 'p0', { kind: 'place', tile: {} }, 12).ok, false);
  assert.equal(
    command(
      game,
      'p0',
      { kind: 'settings', settings: { mapId: courseIds[0] } },
      12,
    ).ok,
    false,
  );
  assert.equal(JSON.stringify(game.track), before);
  heat(game, ['p1', 'p0']);
  assert.deepEqual(
    game.results.map((row) => [row.id, row.place, row.points, row.time]),
    [
      ['p1', 1, 10, 1],
      ['p0', 2, 8, 2],
    ],
  );
  tickGame(game, game.deadline);
  assert.equal(game.phase, 'final');
  assert.ok(command(game, 'p0', { kind: 'new' }, game.phaseAt).ok);
  assert.equal(game.phase, 'lobby');
  assert.deepEqual(
    standings(game).map((p) => p.points),
    [0, 0],
  );
  assert.equal(game.settings.mapId, courseIds[0]);
});

test('best of three repeats the chosen circuit and stops after a second win', () => {
  const game = lobby({ format: 'best3', mapId: courseIds[0] });
  start(game);
  assert.deepEqual(game.schedule, Array(3).fill(courseIds[0]));
  const geometry = game.version;
  heat(game, ['p0', 'p1']);
  assert.equal(seriesComplete(game), false);
  advance(game);
  assert.equal(game.version, geometry);
  heat(game, ['p0', 'p1']);
  assert.equal(seriesComplete(game), true);
  advance(game);
  assert.equal(game.round, 2);
  assert.equal(game.phase, 'final');
  assert.equal(standings(game)[0].wins, 2);
});

test('best of three plays decider at one win each, DNF gives zero points', () => {
  const game = lobby({ format: 'best3', graceTime: 2 });
  start(game);
  heat(game, ['p1']);
  assert.equal(game.results[1].points, 0);
  advance(game);
  heat(game, ['p0']);
  advance(game);
  assert.equal(game.round, 3);
  heat(game, ['p1', 'p0']);
  advance(game);
  assert.equal(game.phase, 'final');
  assert.equal(standings(game)[0].id, 'p1');
});

test('cup uses each catalog course exactly once and keeps equal championship places', () => {
  const game = lobby({ format: 'cup', mapId: courseIds[0] });
  start(game);
  assert.deepEqual(game.schedule, courseIds);
  const versions = new Set();
  for (let i = 0; i < courseIds.length; i++) {
    versions.add(game.version);
    tickGame(game, game.deadline);
    const time = game.phaseAt + 1;
    assert.ok(finish(game, 'p0', time).ok);
    assert.ok(finish(game, 'p1', time).ok);
    assert.deepEqual(
      game.results.map((r) => r.place),
      [1, 1],
    );
    advance(game);
  }
  assert.equal(versions.size, courseIds.length);
  assert.equal(game.phase, 'final');
  assert.deepEqual(
    standings(game).map((p) => [p.place, p.points, p.wins]),
    [
      [1, 10 * courseIds.length, courseIds.length],
      [1, 10 * courseIds.length, courseIds.length],
    ],
  );
});

test('random schedules are public, bounded and drawn once by the race authority', () => {
  for (const [format, count] of [
    ['single', 1],
    ['best3', 3],
    ['cup', courseIds.length],
  ]) {
    const game = lobby({ format, shuffle: true });
    start(game);
    assert.equal(game.schedule.length, count);
    assert.equal(new Set(game.schedule).size, Math.min(count, courseIds.length));
    assert.ok(game.schedule.every((id) => courseIds.includes(id)));
    const restored = JSON.parse(JSON.stringify(game));
    assert.deepEqual(publicGame(restored).schedule, game.schedule);
    heat(game, ['p0', 'p1']);
    heat(restored, ['p0', 'p1']);
    advance(restored);
    advance(game);
    assert.equal(restored.version, game.version);
  }
});

test('custom course is checked atomically, copied, shared, and preserved for a rematch', () => {
  const custom = makeTrack('neon');
  custom.name = 'Garagensprint';
  const game = lobby({ format: 'cup' });
  const select = {
    kind: 'settings',
    settings: { format: 'cup', mapId: 'custom' },
    track: custom,
  };
  assert.equal(command(game, 'p1', select, 0).ok, false);
  const preview = game.track;
  assert.equal(
    command(game, 'p0', { ...select, track: { ...custom, tiles: [] } }, 0).ok,
    false,
  );
  assert.equal(game.track, preview);
  assert.equal(game.settings.mapId, courseIds[0]);
  assert.ok(command(game, 'p0', select, 1).ok);
  const version = versionOf(custom);
  custom.tiles.length = 0;
  assert.equal(game.version, version);
  assert.equal(Object.isFrozen(game.track.tiles), true);
  assert.equal(Object.hasOwn(publicGame(game), '_customTrack'), false);
  start(game);
  assert.equal(game.schedule[0], 'custom');
  assert.equal(game.track.name, 'Garagensprint');
  assert.equal(game.version, version);
  assert.deepEqual(game.schedule.slice(1), courseIds);
  while (game.phase !== 'final') {
    heat(game, ['p0', 'p1']);
    advance(game);
  }
  assert.ok(command(game, 'p0', { kind: 'new' }, game.phaseAt).ok);
  assert.equal(game.track.name, 'Garagensprint');
  assert.equal(game.version, version);
});

test('saved six-course, seven-course and Caldera-only cups keep their schedule until the next cup', () => {
  for (const schedule of [courseIds.slice(2), courseIds.slice(1), ['caldera-rift']]) {
    const original = lobby({ format: 'cup', mapId: schedule[0] });
    start(original);
    original.schedule = schedule;
    original.settings.rounds = schedule.length;
    const resumed = JSON.parse(JSON.stringify(original));
    for (const id of schedule) {
      assert.equal(resumed.version, versionOf(getCourse(id)));
      heat(resumed, ['p0', 'p1']);
      advance(resumed);
    }
    assert.equal(resumed.phase, 'final');
    assert.ok(command(resumed, resumed.hostId, { kind: 'new' }, resumed.phaseAt).ok);
    start(resumed);
    assert.equal(resumed.schedule[0], schedule[0]);
    assert.equal(resumed.schedule.length, courseIds.length);
    assert.deepEqual(new Set(resumed.schedule), new Set(courseIds));
  }
});

test('host migration and late entry preserve the current track, roster, and results', () => {
  const game = lobby({ format: 'best3' });
  start(game);
  const version = game.version;
  assert.ok(addPlayer(game, { id: 'late', name: 'Jade' }).ok);
  assert.equal(game.players.at(-1).spectator, true);
  setConnected(game, 'p0', false);
  assert.equal(game.hostId, 'p1');
  tickGame(game, game.deadline);
  assert.equal(finish(game, 'late', game.phaseAt + 1).ok, false);
  setConnected(game, 'p0', true);
  assert.equal(game.version, version);
  assert.equal(game.hostId, 'p1');
  assert.ok(finish(game, 'p1', game.phaseAt + 2).ok);
  tickGame(game, game.deadline);
  assert.equal(game.results.length, 2);
  assert.equal(game.results.find((p) => p.id === 'p0').time, null);
  advance(game);
  assert.equal(game.players.at(-1).spectator, false);
  assert.equal(game.players.at(-1).starts, 1);
});

test('lobby settings validate formats, circuits, authority-only options and profile', () => {
  const game = lobby({ online: true }, 1);
  assert.equal(command(game, 'p0', { kind: 'start' }, 0).ok, false);
  assert.equal(getCourse('tunnel-of-mileage'), null);
  assert.throws(() => createGame({ mapId: 'tunnel-of-mileage' }), RangeError);
  assert.throws(() => createGame({ mapId: 'custom' }), RangeError);
  assert.ok(!('collisions' in game.settings));
  assert.throws(() => createGame({ collisions: true }), RangeError);
  assert.equal(
    command(game, 'p0', { kind: 'settings', settings: { rounds: 4 } }, 0).ok,
    false,
  );
  assert.equal(
    command(game, 'p0', { kind: 'settings', settings: { format: 'drag' } }, 0)
      .ok,
    false,
  );
  assert.equal(
    command(game, 'p0', { kind: 'settings', settings: { raceTime: 1 } }, 0).ok,
    false,
  );
  assert.ok(
    command(
      game,
      'p0',
      { kind: 'profile', name: 'Jade', car: 'buggy', color: '#12abcf' },
      0,
    ).ok,
  );
  assert.equal(game.players[0].car, 'buggy');
  assert.ok(command(game, 'p0', { kind: 'ready', ready: true }, 0).ok);
  assert.equal(game.phase, 'lobby');
  assert.throws(
    () =>
      createGame(
        { mapId: 'custom', maxTiles: 8 },
        {
          ...makeTrack(),
          tiles: [
            ...makeTrack().tiles,
            { id: 'n', type: 'straight', x: 3, z: 1, rot: 0, h: 0 },
          ],
        },
      ),
    RangeError,
  );
});
