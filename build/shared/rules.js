// The authority (server or local single player) owns the clock and the match draw.
import { COURSES, getCourse } from './courses.js';
import { LIMITS, cloneTrack, validateTrack, versionOf } from './tiles.js';

export const CARS = Object.freeze([
  'sport',
  'rally',
  'buggy',
  'muscle',
  'kart',
]);
export const SCORE = Object.freeze([10, 8, 6, 5, 4, 3, 2, 1]);
export const DEFAULT_SETTINGS = Object.freeze({
  format: 'single',
  mapId: COURSES[0].id,
  shuffle: false,
  raceTime: 480,
  graceTime: 12,
  collisions: false,
  online: false,
  ...LIMITS,
});
const courseIds = COURSES.map((course) => course.id);
const integerRanges = {
  raceTime: [5, 1200],
  graceTime: [2, 60],
  maxTiles: [8, 2000],
  maxMoving: [0, 200],
};
const success = () => ({ ok: true });
const fail = (error) => ({ ok: false, error });

function settingsError(settings) {
  if (!settings || typeof settings !== 'object' || Array.isArray(settings)) {
    return 'Ungültige Renneinstellungen.';
  }
  for (const [key, value] of Object.entries(settings)) {
    if (Object.hasOwn(integerRanges, key)) {
      const [min, max] = integerRanges[key];
      if (!Number.isInteger(value) || value < min || value > max)
        return 'Einstellung ausserhalb des erlaubten Bereichs: ' + key;
    } else if (key === 'format') {
      if (!['single', 'best3', 'cup'].includes(value))
        return 'Unbekanntes Rennformat.';
    } else if (key === 'mapId') {
      if (value !== 'custom' && !courseIds.includes(value))
        return 'Unbekannte Strecke.';
    } else if (['online', 'collisions', 'shuffle'].includes(key)) {
      if (typeof value !== 'boolean') return 'Ungültiger Schalter.';
    } else return 'Unbekannte Einstellung.';
  }
  return '';
}
function raceCount({ format, mapId }) {
  if (format === 'best3') return 3;
  if (format === 'cup') return courseIds.length + Number(mapId === 'custom');
  return 1;
}
function freezeTrack(track) {
  for (const tile of track.tiles) Object.freeze(tile);
  Object.freeze(track.tiles);
  return Object.freeze(track);
}
function selectedTrack(id, custom) {
  // New settings are validated against the catalog. A saved schedule can be older.
  return id === 'custom' ? custom : freezeTrack(getCourse(id, { includeRetired: true }));
}
function configure(game, changes, upload) {
  const error = settingsError(changes);
  if (error) return fail(error);
  const settings = { ...game.settings, ...changes };
  let custom = game._customTrack;
  if (upload !== undefined) {
    if (settings.mapId !== 'custom')
      return fail('Für einen Import bitte die eigene Strecke wählen.');
    const result = validateTrack(upload, settings);
    if (!result.ok) return result;
    custom = freezeTrack(cloneTrack(upload));
  }
  if (settings.mapId === 'custom' && !custom)
    return fail('Bitte eine gespeicherte Strecke auswählen.');
  settings.rounds = raceCount(settings);
  const track = selectedTrack(settings.mapId, custom);
  Object.assign(game, {
    settings,
    track,
    version: versionOf(track),
    _customTrack: custom,
  });
  game.revision++;
  return success();
}

export function createGame(settings = {}, customTrack) {
  const game = {
    phase: 'lobby',
    round: 0,
    schedule: [],
    settings: { ...DEFAULT_SETTINGS },
    players: [],
    hostId: null,
    track: null,
    version: '',
    revision: 0,
    phaseAt: 0,
    deadline: null,
    results: [],
    _customTrack: null,
  };
  const result = configure(game, settings, customTrack);
  if (!result.ok) throw new RangeError(result.error);
  return game;
}

function profileError(name, car, color) {
  if (typeof name !== 'string' || !name.trim() || name.length > 24)
    return 'Bitte einen Namen mit 1 bis 24 Zeichen wählen.';
  if (
    !CARS.includes(car) ||
    typeof color !== 'string' ||
    !/^#[a-f0-9]{6}$/i.test(color)
  )
    return 'Ungültige Fahrzeugauswahl.';
  return '';
}
export function addPlayer(g, profile) {
  const { id, name, car = 'sport', color = '#ffbc42' } = profile ?? {};
  if (
    typeof id !== 'string' ||
    !/^[\w-]{1,80}$/.test(id) ||
    Object.hasOwn(Object.prototype, id)
  )
    return fail('Ungültige Sitzung.');
  const error = profileError(name, car, color);
  if (error) return fail(error);
  if (g.players.some((p) => p.id === id))
    return fail('Platz bereits vergeben.');
  if (g.players.length >= 8) return fail('Alle acht Plätze sind belegt.');
  const p = {
    id,
    name: name.trim(),
    car,
    color,
    connected: true,
    spectator: g.phase !== 'lobby',
    ready: false,
    points: 0,
    wins: 0,
    placeSum: 0,
    starts: 0,
    finishTime: null,
    personalTime: null,
  };
  g.players.push(p);
  if (!g.hostId || !g.players.find((q) => q.id === g.hostId)?.connected)
    g.hostId = id;
  return success();
}
export function setConnected(g, id, connected) {
  const p = g.players.find((v) => v.id === id);
  if (!p) return fail('Platz unbekannt.');
  p.connected = Boolean(connected);
  if (!p.connected && g.hostId === id)
    g.hostId = g.players.find((q) => q.connected)?.id ?? null;
  if (p.connected && !g.hostId) g.hostId = id;
  return success();
}
export function activeTrack(g) {
  return g.track;
}
export function standings(g) {
  const order = (a, b) => {
    if (g.settings.format === 'best3' && a.wins !== b.wins)
      return b.wins - a.wins;
    // Missing a heat has the same ranking weight as a DNF.
    return (
      b.points - a.points ||
      b.wins - a.wins ||
      a.placeSum +
        (g.round - a.starts) * 9 -
        (b.placeSum + (g.round - b.starts) * 9)
    );
  };
  let place = 1;
  return g.players
    .filter((p) => p.starts > 0 || g.round === 0)
    .sort(order)
    .map((p, i, list) => {
      if (i && order(p, list[i - 1]) !== 0) place = i + 1;
      return { ...p, place };
    });
}
function phase(g, next, now, duration = null) {
  g.phase = next;
  g.phaseAt = now;
  g.deadline = duration === null ? null : now + duration;
}
function drawSchedule(settings) {
  const { format, mapId, shuffle, rounds } = settings;
  if (!shuffle && format === 'best3') return Array(rounds).fill(mapId);
  const pool = [...courseIds];
  if (shuffle) {
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }
  } else if (mapId !== 'custom') {
    const start = pool.indexOf(mapId);
    pool.push(...pool.splice(0, start));
  }
  const schedule = mapId === 'custom' ? ['custom'] : [];
  while (schedule.length < rounds)
    schedule.push(...pool.slice(0, rounds - schedule.length));
  return schedule;
}
function countdown(g, now) {
  const mapId = g.schedule[g.round];
  const track = selectedTrack(mapId, g._customTrack);
  g.round++;
  g.track = track;
  g.version = versionOf(track);
  g.revision++;
  g.results = [];
  for (const p of g.players) {
    p.ready = false;
    p.spectator = !p.connected;
    p.finishTime = null;
    p.personalTime = null;
    if (!p.spectator) p.starts++;
  }
  phase(g, 'countdown', now, 3);
}
function results(g, now) {
  const racers = g.players.filter((p) => !p.spectator);
  racers.sort(
    (a, b) => (a.finishTime ?? Infinity) - (b.finishTime ?? Infinity),
  );
  let rank = 1;
  g.results = racers.map((p, i) => {
    if (i && p.finishTime !== racers[i - 1].finishTime) rank = i + 1;
    const place = p.finishTime === null ? null : rank;
    const points = place === null ? 0 : SCORE[place - 1];
    p.points += points;
    p.wins += Number(place === 1);
    p.placeSum += place ?? 9;
    return { id: p.id, name: p.name, place, time: p.finishTime, personalTime: p.personalTime, points };
  });
  phase(g, 'results', now, 8);
}
export function seriesComplete(g) {
  return (
    g.round >= g.settings.rounds ||
    (g.settings.format === 'best3' && g.players.some((p) => p.wins >= 2))
  );
}
function next(g, now) {
  if (seriesComplete(g)) phase(g, 'final', now);
  else countdown(g, now);
}
export function tickGame(g, now) {
  if (!Number.isFinite(now) || g.deadline === null || now < g.deadline) return;
  switch (g.phase) {
    case 'countdown':
      phase(g, 'race', now, g.settings.raceTime);
      break;
    case 'race':
      results(g, now);
      break;
    case 'results':
      next(g, now);
      break;
  }
}
export function finish(g, id, now, attemptTime = now - g.phaseAt) {
  const p = g.players.find((v) => v.id === id);
  if (g.phase !== 'race' || !p || p.spectator || p.finishTime !== null)
    return fail('Kein offener Zieleinlauf.');
  if (!Number.isFinite(now) || now < g.phaseAt || now >= g.deadline)
    return fail('Zielzeit ausserhalb des Rennfensters.');
  if (!Number.isFinite(attemptTime) || attemptTime < 0)
    return fail('Ungültige Fahrzeit.');
  p.finishTime = Math.round((now - g.phaseAt) * 1000) / 1000;
  p.personalTime = Math.round(attemptTime * 1000) / 1000;
  g.deadline = Math.min(g.deadline, now + g.settings.graceTime);
  if (g.players.every((v) => v.spectator || v.finishTime !== null))
    results(g, now);
  return success();
}

export function command(g, id, op, now = 0) {
  if (!op || typeof op !== 'object' || !Number.isFinite(now))
    return fail('Ungültige Nachricht.');
  const p = g.players.find((v) => v.id === id);
  if (!p || !p.connected) return fail('Platz ist nicht verbunden.');
  tickGame(g, now);
  if (op.kind === 'profile' && g.phase === 'lobby') {
    const { name = p.name, car = p.car, color = p.color } = op;
    const error = profileError(name, car, color);
    if (error) return fail(error);
    Object.assign(p, { name: name.trim(), car, color });
    return success();
  }
  if (op.kind === 'ready' && g.phase === 'lobby') {
    if (op.ready !== undefined && typeof op.ready !== 'boolean')
      return fail('Ungültige Bereitschaft.');
    p.ready = op.ready ?? !p.ready;
    return success();
  }
  if (id !== g.hostId) return fail('Nur die Spielleitung kann das ändern.');
  if (op.kind === 'settings' && g.phase === 'lobby') {
    if (
      op.settings &&
      ['online', 'maxTiles', 'maxMoving', 'rounds'].some((key) =>
        Object.hasOwn(op.settings, key),
      )
    )
      return fail('Diese Systemeinstellungen sind festgelegt.');
    return configure(g, op.settings, op.track);
  }
  if (op.kind === 'start' && g.phase === 'lobby') {
    if (g.settings.online && g.players.filter((q) => q.connected).length < 2)
      return fail('Mindestens zwei Spieler erforderlich.');
    g.schedule = drawSchedule(g.settings);
    countdown(g, now);
    return success();
  }
  if (op.kind === 'next' && g.phase === 'results') {
    next(g, now);
    return success();
  }
  if (op.kind === 'new' && g.phase === 'final') {
    const { rounds, ...settings } = g.settings;
    // A resumed series may have just finished on a retired circuit.
    if (settings.mapId !== 'custom' && !courseIds.includes(settings.mapId))
      settings.mapId = DEFAULT_SETTINGS.mapId;
    const fresh = createGame(
      settings,
      settings.mapId === 'custom' ? g._customTrack : undefined,
    );
    for (const player of g.players.filter((q) => q.connected))
      addPlayer(fresh, player);
    fresh.hostId = id;
    fresh.revision = g.revision + 1;
    Object.assign(g, fresh);
    return success();
  }
  return fail('Aktion in dieser Phase nicht verfügbar.');
}
// Uploads are kept once by the authority. Only the current circuit travels to the clients.
export function publicGame(g) {
  const { _customTrack, ...visible } = g;
  return visible;
}
