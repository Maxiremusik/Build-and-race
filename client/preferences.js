import { COURSES } from '../shared/courses.js';
import { CARS } from '../shared/rules.js';
import { driver } from './driver.js';
import { assignKey, bindable, defaults } from './bindings.js';

const between = (min, max) => x => Number.isFinite(x) && x >= min && x <= max;
const flag = x => typeof x === 'boolean';
const oneOf = values => x => values.includes(x);
const text = (x, size) => typeof x === 'string' && !!x.trim() && x.length <= size;

// Positive lists apply in both directions, including nested keyboard bindings.
// Never sync the storage namespace or a complete in-memory player object.
const fields = {
  profile: {
    name: x => text(x, 24), nameConfirmed: flag, car: oneOf(CARS),
    color: x => typeof x === 'string' && /^#[a-f0-9]{6}$/i.test(x),
  },
  settings: {
    language: oneOf(['auto', 'de', 'en']),
    volume: between(0, 1), muted: flag, quality: oneOf(['auto', 'low', 'medium', 'high']),
    weather: oneOf(['dynamic', 'clear', 'overcast', 'rain', 'fog']),
    reducedMotion: flag, cameraShake: flag, showGhost: flag, driveHints: flag, cameraStyle: oneOf([0, 1, 2]),
    xrComfort: flag, xrHaptics: flag, xrQuality: oneOf(['performance', 'balanced', 'quality']),
    gasAuto: flag, sensitivity: between(.3, 2), controlSize: between(.7, 1.5), controlsLeftHanded: flag,
  },
  'race-series-2': {
    format: oneOf(['single', 'best3', 'cup']), mapId: oneOf(['custom', ...COURSES.map(c => c.id)]),
    raceTime: x => Number.isInteger(x) && x >= 5 && x <= 1200, shuffle: flag,
  },
};
export const preferenceKeys = Object.keys(fields);
export function filterPreference(key, value) {
  const result = {};
  for (const [field, valid] of Object.entries(fields[key])) {
    if (valid(value?.[field])) result[field] = value[field];
  }
  if (key === 'settings' && value?.bindings) {
    const bindings = {};
    for (const action of Object.keys(defaults)) {
      const code = value.bindings[action];
      if (bindable(code)) assignKey(bindings, action, code);
    }
    result.bindings = bindings;
  }
  return result;
}
// These per-device flags and the quick race never replace the synced cup.
const localPreferences = {
  'portal-course': oneOf(['', ...COURSES.map(c => c.id)]),
  'portal-hub': flag,
  'portal-visited': flag, // Legacy hint, only read with permission.
  'controls-learned': flag,
};
const isHint = key => key === 'controls-learned' || key === 'portal-visited';
export function lookup(key, fallback) {
  const value = (isHint(key) ? driver.hints : driver.saves).read('buildrace.' + key, fallback);
  if (Object.hasOwn(localPreferences, key)) return localPreferences[key](value) ? value : fallback;
  if (key === 'selected-course-2') {
    if (text(value, 80) || (Number.isSafeInteger(value?.id) && text(value.name, 80))) return value;
    return fallback;
  }
  const clean = filterPreference(key, value);
  if (key === 'settings' && Object.hasOwn(value, 'throttleResponse')) {
    delete value.throttleResponse;
    driver.saves.write('buildrace.settings', value);
  }
  return clean;
}

export function store(key, value) {
  const local = 'buildrace.' + key;
  if (key === 'portal-hub') return driver.saves.write(local, value, { makeSpace: false });
  if (isHint(key)) return driver.hints.write(local, value, { makeSpace: false });
  if (key === 'selected-course-2' || Object.hasOwn(localPreferences, key))
    return driver.saves.write(local, value);
  const previous = driver.saves.read(local);
  const updated = Number.isSafeInteger(previous?.updated) ? previous.updated : 0;
  driver.saves.write(local, { ...filterPreference(key, value), updated: Math.max(Date.now(), updated + 1) });
  driver.changed();
}
