import { tr } from './i18n.js';
export const defaults = {
  gas: 'KeyW',
  brake: 'KeyS',
  left: 'KeyA',
  right: 'KeyD',
  handbrake: 'Space',
  respawn: 'KeyR',
  camera: 'KeyC',
};
const arrows = {
  ArrowUp: 'gas',
  ArrowDown: 'brake',
  ArrowLeft: 'left',
  ArrowRight: 'right',
};
export function actionFor(code, custom) {
  const bindings = { ...defaults, ...custom };
  return Object.keys(bindings).find((key) => bindings[key] === code) || arrows[code];
}

// A remapped arrow overrides its secondary binding, including in the tutorial.
export function actionKeys(action, custom) {
  const codes = [custom?.[action] || defaults[action], ...Object.keys(arrows)];
  return [...new Set(codes)].filter((code) => actionFor(code, custom) === action);
}

export function keyLabel(code) {
  const label = { Space: tr('Leertaste'), ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→' };
  return label[code] || code.replace(/^(Key|Digit)/, '');
}

// These codes are reserved by the browser, the menu or DriveInput.
export function bindable(code) {
  return typeof code === 'string' && /^[A-Za-z0-9]{1,32}$/.test(code) &&
    !/^(Tab|Escape|Unidentified|Control(Left|Right)|Alt(Left|Right)|Meta(Left|Right))$/.test(code);
}

// Move the displaced primary key to the other action. Secondary arrows
// remain fallbacks, so binding one never silently replaces a primary key.
export function assignKey(custom, action, code) {
  const bindings = { ...defaults, ...custom };
  const other = Object.keys(defaults).find(key => key !== action && bindings[key] === code);
  if (other) custom[other] = bindings[action];
  custom[action] = code;
  return other;
}
