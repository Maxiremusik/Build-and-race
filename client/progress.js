import { saveSeries } from './series.js';
import { driver } from './driver.js';
import { RECORDS, RESUME, bytes } from './local-saves.js';
import { COURSES } from '../shared/courses.js';
import { RULESET } from '../shared/physics.js';
import { validateTrack, versionOf } from '../shared/tiles.js';

const keyFor = (track, mode) =>
  JSON.stringify([versionOf(track), RULESET, mode]);
export function hasResume() {
  const game = readResume()?.game;
  return Boolean(game?.track && game.settings && Array.isArray(game.results) &&
    game.schedule.length && game.schedule.every(id => id === 'custom'
      ? validateTrack(game._customTrack).ok : COURSES.some(c => c.id === id)));
}
export function readResume() {
  const value = driver.saves.read(RESUME);
  const game = value?.game;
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

// A record key is the full layout (no track name or tile IDs), physics rules
// and contact class. Only compare identical keys. Never transplant a slower
// ghost or individual splits onto a faster run from another device.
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
      splits: Array.isArray(splits) && splits.length <= 101 &&
        splits.every(t => t === null || Number.isFinite(t) && t >= 0 && t <= time + .001)
        ? splits : [],
    };
    if (local && Array.isArray(samples) && samples.length <= 3601 &&
        samples.every(row => Array.isArray(row) && row.length <= 12 && row.every(Number.isFinite)))
      record.samples = samples;
    records[key] = record;
  }
  return records;
}

export const getRecord = (track, mode = 'standard') =>
  readRecords()[keyFor(track, mode)] ?? null;
export function recordRun(track, time, samples, mode = 'standard', splits = []) {
  const records = readRecords();
  const key = keyFor(track, mode);
  if (records[key]?.time <= time)
    return { record: records[key], improved: false, saved: true };
  const record = { time, samples: samples.slice(0, 3601), splits, updated: Date.now() };
  records[key] = record;
  const others = Object.entries(records)
    .filter(([id, entry]) => id !== key && entry.samples?.length)
    .sort((a, b) => a[1].updated - b[1].updated);
  while (others.length >= 12) delete others.shift()[1].samples;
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
