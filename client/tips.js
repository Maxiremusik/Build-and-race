import { driver } from './driver.js';
import { tr } from './i18n.js';

// Only the names of tips are remembered. The active driver's hints store
// stays in memory unless the player has opted into remembering help.
const key = 'buildrace.tips.v1';
const names = ['rotate', 'start', 'brake', 'reset', 'direction', 'hands', 'controllers'];

function readTips(owner) {
  const saved = owner.hints.read(key, []);
  if (Array.isArray(saved)) {
    for (const name of names) if (saved.includes(name)) owner.seenTips.add(name);
  }
}

function writeTips(owner) {
  // A dismissed hint is never worth evicting a track preview or ghost.
  owner.hints.write(key, [...owner.seenTips], { makeSpace: false });
}

export function rememberCurrentTips(owner) {
  if (!owner.seenTips.size) return;
  readTips(owner);
  writeTips(owner);
}

// Call when a tip can actually be seen. Keep the common HUD path free of
// storage reads, including after the user has withdrawn permission.
export function takeTip(name, owner = driver) {
  if (!names.includes(name) || owner.seenTips.has(name) || owner.lifetime.signal.aborted) return false;
  readTips(owner);
  if (owner.seenTips.has(name)) return false;
  owner.seenTips.add(name);
  writeTips(owner);
  return true;
}

export const turnHint = () => tr('Dreh dein Handy quer, um mehr von der Strecke zu sehen.');
