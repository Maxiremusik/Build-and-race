import { PUBLICATION_VERSION } from '../shared/publication.js';
import { driver } from './driver.js';

export const choiceKey = () => driver.choicePrefix + 'buildrace.publication.v' + PUBLICATION_VERSION;

export function publicationChoice() {
  if (driver.sessionChoice) return driver.sessionChoice;
  try { return driver.choices.getItem(choiceKey()); }
  catch { return null; }
}

export function choosePublication(allow) {
  const value = allow ? 'allow' : 'deny';
  driver.publicationRevision++;
  try {
    driver.choices.setItem(choiceKey(), value);
    driver.sessionChoice = undefined;
  } catch {
    driver.sessionChoice = value;
    // If the quota is full, a stale grant must not apply on the next load.
    try { driver.choices.removeItem(choiceKey()); } catch {}
  }
}

// A random, local marker binds a saved recording to the guest credential's
// lifetime. A portal login gets fresh credentials even for a returning account.
// Never put a guest key, portal ID or login token into a save or a public body.
export function resetRecordingOwner() {
  driver.sessionMarker = undefined;
  try { driver.credentials.removeItem('br.recording-owner'); } catch {}
}

export function recordingOwner() {
  if (driver.sessionMarker) return driver.sessionMarker;
  const key = 'br.recording-owner';
  const fresh = () => Array.from(crypto.getRandomValues(new Uint8Array(16)),
    byte => byte.toString(16).padStart(2, '0')).join('');
  try {
    const id = driver.credentials.getItem(key);
    if (id) return id;
    const marker = fresh();
    driver.credentials.setItem(key, marker);
    return marker;
  } catch {
    return driver.sessionMarker = fresh();
  }
}

export function canPublish(owner = driver, revision = owner.publicationRevision) {
  return owner === driver && revision === owner.publicationRevision && publicationChoice() === 'allow';
}
