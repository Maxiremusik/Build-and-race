import { COURSES } from '../shared/courses.js';
import { CARS, validCarColor, validDriverName } from '../shared/rules.js';
import { driver } from './driver.js';
import { assignKey, bindable, defaults } from './bindings.js';

const between = (min, max) => x => Number.isFinite(x) && x >= min && x <= max;
const flag = x => typeof x === 'boolean';
const oneOf = values => x => values.includes(x);
const text = (x, size) => typeof x === 'string' && !!x.trim() && x.length <= size;

// Validate saved preferences, including nested keyboard bindings.
const fields = {
  profile: {
    name: validDriverName, nameConfirmed: flag, car: oneOf(CARS), color: validCarColor,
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
export function lookup(key, fallback) {
  const storage = key === 'controls-learned' ? driver.hints : driver.saves;
  const value = storage.read('buildrace.' + key, fallback);
  if (key === 'controls-learned') return flag(value) ? value : fallback;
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
  if (key === 'controls-learned') return driver.hints.write(local, value, { makeSpace: false });
  if (key === 'selected-course-2') return driver.saves.write(local, value);
  driver.saves.write(local, filterPreference(key, value));
}
