import { driver } from './driver.js';
import { RULESET } from '../shared/physics.js';
import { versionOf } from '../shared/tiles.js';

const resumeKey = 'buildrace.single.race.v2';
const recordKey = 'buildrace.records.v1';
const safeRead = (key, fallback) => {
  try {
    return JSON.parse(driver.saves.getItem(key)) ?? fallback;
  } catch {
    return fallback;
  }
};
const keyFor = (track, mode) =>
  JSON.stringify([versionOf(track), RULESET, mode]);
export const hasResume = () => Boolean(readResume());
export function readResume() {
  const value = safeRead(driver.key(resumeKey), null);
  return value?.format === 2 &&
    value?.ruleset === RULESET &&
    ['countdown', 'race', 'results'].includes(value.game?.phase) &&
    Array.isArray(value.game.schedule) &&
    value.game?.players?.length === 1
    ? value
    : null;
}
export function saveResume(state) {
  try {
    driver.saves.setItem(
      driver.key(resumeKey),
      JSON.stringify({ ...state, format: 2, ruleset: RULESET }),
    );
    return true;
  } catch {
    return false;
  }
}
export function clearResume() {
  try {
    driver.saves.removeItem(driver.key(resumeKey));
  } catch {}
}
export const getRecord = (track, mode = 'standard') =>
  safeRead(driver.key(recordKey), {})[keyFor(track, mode)] ?? null;
export function recordRun(track, time, samples, mode = 'standard', splits = []) {
  const records = safeRead(driver.key(recordKey), {});
  const key = keyFor(track, mode);
  if (records[key]?.time <= time)
    return { record: records[key], improved: false, saved: true };
  const record = { time, samples: samples.slice(0, 3601), splits, updated: Date.now() };
  records[key] = record;
  // Poses dominate storage. Retain the times and splits even for courses
  // whose large pose arrays have aged out of the twelve-ghost cache.
  const others = Object.entries(records)
    .filter(([id, entry]) => id !== key && entry.samples?.length)
    .sort((a, b) => a[1].updated - b[1].updated);
  function dropOldestGhost() {
    const [, entry] = others.shift();
    delete entry.samples;
  }
  while (others.length >= 12) dropOldestGhost();
  while (true) {
    try {
      driver.saves.setItem(driver.key(recordKey), JSON.stringify(records));
      return { record, improved: true, saved: true, ghostSaved: Boolean(records[key].samples?.length) };
    } catch {
      if (others.length) {
        dropOldestGhost();
      } else if (records[key].samples) {
        const { time, splits, updated } = record;
        records[key] = { time, splits, updated };
      } else return { record, improved: true, saved: false };
    }
  }
}
export function ghostPose(samples, tick) {
  if (!samples?.length || tick > samples.at(-1)[0]) return null;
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
