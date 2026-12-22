import { saveSeries } from './series.js';
import { driver } from './driver.js';
import { RECORDS, RESUME, bytes, oldestGhosts } from './local-saves.js';
import { COURSES, getCourse } from '../shared/courses.js';
import { RULESET, STEP } from '../shared/physics.js';
import { MAX_SAMPLES } from '../shared/replay.js';
import { validPoses } from './run-recording.js';
import { validateTrack, versionOf } from '../shared/tiles.js';

const keyFor = track => JSON.stringify([versionOf(track), RULESET, 'standard']);
export function hasResume() {
  const game = readResume()?.game;
  return Boolean(game?.track && game.settings && Array.isArray(game.results) &&
    game.schedule.length && game.schedule.every(id => id === 'custom'
      ? validateTrack(game._customTrack).ok : COURSES.some(c => c.id === id)));
}
export function readResume() {
  const value = driver.saves.read(RESUME);
  const game = value?.game;
  // A rematch validates the saved settings again, including keys from older versions.
  delete game?.settings?.collisions;
  return value?.format === 2 && value.ruleset === RULESET &&
    ['countdown', 'race', 'results'].includes(game?.phase) &&
    Array.isArray(game.schedule) && game.schedule.every(id => typeof id === 'string') &&
    Array.isArray(game.players) && game.players.length === 1 && game.players[0]?.id &&
    (!game.track || validateTrack(game.track).ok) &&
    (!value.car || [value.car.x, value.car.z, value.car.y, value.tick].every(Number.isFinite))
    ? value : null;
}
export function saveResume(state) {
  saveSeries(state.game);
  const resume = { ...state, format: 2, ruleset: RULESET };
  if (bytes(JSON.stringify(resume.recording ?? resume.completedRun ?? null)) > 1024 * 1024) {
    delete resume.recording;
    delete resume.completedRun;
    driver.warn('Serie ohne Replay gespeichert. Diese Fahrt kann nicht in die Rangliste.');
  }
  return driver.saves.write(RESUME, resume);
}
export function clearResume() {
  driver.saves.remove(RESUME);
}

// Preserve legacy keys so a synced save stays readable. Only standard runs
// supply best times, splits and ghosts. Older finishes still count for series progress.
function validKey(key) {
  try {
    const parts = JSON.parse(key);
    return Array.isArray(parts) && parts.length === 3 && parts.every(s => typeof s === 'string') &&
      /^br1[|](coast|neon|canyon)([|][a-zA-Z0-9]+(,-?[0-9]+){5})*$/.test(parts[0]) &&
      /^br-[a-z0-9-]+$/.test(parts[1]) && ['standard', 'contact'].includes(parts[2]);
  } catch { return false; }
}

export function readRecords(source = driver.saves.read(RECORDS, {}), local = true) {
  const records = {};
  if (!source || typeof source !== 'object' || Array.isArray(source)) return records;
  for (const [key, value] of Object.entries(source)) {
    if (!validKey(key) || !Number.isFinite(value?.time) || value.time <= 0) continue;
    const { time, samples, splits, updated } = value;
    const record = {
      time, updated: Number.isSafeInteger(updated) ? updated : 0,
      ...(value.custom === true && { custom: true }),
      splits: Array.isArray(splits) && splits.length <= 101 &&
        splits.every(t => t === null || Number.isFinite(t) && t >= 0 && t <= time + .001)
        ? splits : [],
    };
    if (local && Array.isArray(samples) && samples.length <= MAX_SAMPLES &&
        samples.every(row => Array.isArray(row) && row.length <= 12 && row.every(Number.isFinite)))
      record.samples = samples;
    records[key] = record;
  }
  return records;
}

export const getRecord = track => readRecords()[keyFor(track)] ?? null;

// Names and tile IDs can change. Older saves have only the layout key, so
// migrate exact matches across physics versions, but never a new custom run.
const courseIds = new Map(COURSES.map(c => [versionOf(getCourse(c.id)), c.id]));
const finishedKey = 'buildrace.finished.v1';
export const isSeriesCourse = (track, id) => !!id && courseIds.get(versionOf(track)) === id;

export function mergeFinished(records, additions = [], otherRecords = {}) {
  const stored = driver.saves.read(finishedKey, []);
  const ids = new Set(Array.isArray(stored) ? stored : []);
  for (const id of additions) ids.add(id);
  for (const source of [records, otherRecords])
    for (const [key, record] of Object.entries(source))
      if (!record.custom) ids.add(courseIds.get(JSON.parse(key)[0]));
  const finished = COURSES.filter(c => ids.has(c.id)).map(c => c.id);
  if (JSON.stringify(stored) !== JSON.stringify(finished)) {
    driver.saves.write(finishedKey, finished);
    driver.changed();
  }
  return finished;
}

export function courseGoal(currentId = '') {
  const records = readRecords(undefined, false);
  const finished = mergeFinished(records);
  const remaining = COURSES.filter(c => !finished.includes(c.id) && c.id !== currentId);
  const next = remaining.find(c => c.difficulty === 'Leicht') ||
    remaining.find(c => c.difficulty === 'Mittel') || remaining[0];
  if (next) return { finished, course: next };
  const choices = COURSES.filter(c => c.id !== currentId);
  const bestTime = course => records[keyFor(getCourse(course.id))]?.time;
  const course = choices.find(bestTime) || choices[0];
  return { finished, course, best: bestTime(course) };
}

export function hasGhostTrace(record) {
  const samples = record?.samples;
  return Number.isFinite(record?.time) && record.time > 0 && validPoses(samples) &&
    samples.length >= 2 && Math.abs(samples.at(-1)[0] * STEP - record.time) < .001;
}

export function recordRun(track, time, samples, splits = [], mapId) {
  const records = readRecords();
  const key = keyFor(track);
  if (!Number.isFinite(time) || time <= 0)
    return { record: records[key], improved: false, saved: false };
  const official = isSeriesCourse(track, mapId);
  // A slower official finish still counts when a copy already holds the record.
  mergeFinished(records, official ? [mapId] : []);
  if (records[key]?.time <= time)
    return { record: records[key], improved: false, saved: true };
  const record = { time, samples: samples.slice(0, MAX_SAMPLES), splits, updated: Date.now(),
    ...(mapId != null && !official && { custom: true }) };
  records[key] = record;
  if (record.samples.length) {
    const others = oldestGhosts(records).filter(entry => entry !== record);
    while (others.length >= 12) delete others.shift().samples;
  }
  const saved = driver.saves.write(RECORDS, records);
  driver.changed();
  return { record, improved: true, saved, ghostSaved: saved && Boolean(record.samples?.length) };
}
export function ghostPose(samples, tick) {
  if (!samples?.length || samples[0].length < 7 || tick > samples.at(-1)[0]) return null;
  let lo = 0,
    hi = samples.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (samples[mid][0] < tick) lo = mid + 1;
    else hi = mid;
  }
  const b = samples[lo],
    a = samples[Math.max(0, lo - 1)],
    f = a[11] !== b[11]
      ? Number(tick >= b[0])
      : Math.min(1, Math.max(0, (tick - a[0]) / (b[0] - a[0] || 1)));
  const state = f < 1 ? a : b;
  const lerp = (i) => a[i] + (b[i] - a[i]) * f;
  return {
    x: lerp(1),
    y: lerp(2),
    z: lerp(3),
    yaw: a[4] + Math.atan2(Math.sin(b[4] - a[4]), Math.cos(b[4] - a[4])) * f,
    pitch: lerp(5),
    roll: lerp(6),
    steerAngle: a.length > 7 && b.length > 7 ? lerp(7) : 0,
    wheelTravel: a.length > 8 && b.length > 8 ? lerp(8) : 0,
    grounded: state.length > 9 ? Boolean(state[9]) : true,
    wheelMask: state[10] ?? 15,
    respawns: state[11] ?? 0,
  };
}
