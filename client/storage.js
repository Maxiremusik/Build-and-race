import { driver } from './driver.js';

// Tracks are separate records so a full device cannot leave a half-written index.
const prefix = 'build-race:track:';
const draftKey = 'build-race:editor-draft:v1';
const preferenceKey = 'build-race:editor-preferences:v1';

function read(key, fallback) {
  try {
    const raw = driver.saves.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function listTracks() {
  const tracks = [];
  try {
    for (let i = 0; i < driver.saves.length; i++) {
      const key = driver.saves.key(i);
      if (!key?.startsWith(driver.key(prefix))) continue;
      const entry = read(key, null);
      if (entry?.track?.schema === 1 && Array.isArray(entry.track.tiles))
        tracks.push(entry);
    }
  } catch {
    /* Private browsing may disable local storage. */
  }
  return tracks.sort((a, b) => b.updated - a.updated);
}

export function makeLocalId() {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  return [...bytes]
    .map((value) => value.toString(16).padStart(2, '0'))
    .join('');
}

export function saveTrack(track, { id, preview } = {}) {
  id = id || makeLocalId();
  const entry = {
    id,
    name: track.name,
    theme: track.theme,
    updated: Date.now(),
    preview: preview || '',
    track,
  };
  driver.saves.setItem(driver.key(prefix + id), JSON.stringify(entry));
  return entry;
}
export function deleteTrack(id) {
  driver.saves.removeItem(driver.key(prefix + id));
}
export function readDraft() {
  const draft = read(driver.key(draftKey), null);
  return draft?.track?.schema === 1 && Array.isArray(draft.track.tiles)
    ? draft
    : null;
}
export function writeDraft(track, view, trackId) {
  driver.saves.setItem(
    driver.key(draftKey),
    JSON.stringify({ track, view, trackId, updated: Date.now() }),
  );
}
export function clearDraft() {
  driver.saves.removeItem(driver.key(draftKey));
}
export function editorPreferences() {
  const prefs = read(driver.key(preferenceKey), {});
  return {
    favorites: Array.isArray(prefs?.favorites) ? prefs.favorites : [],
    recent: Array.isArray(prefs?.recent) ? prefs.recent : [],
    introduced: prefs?.introduced === true,
  };
}
export function saveEditorPreferences(preferences) {
  try {
    driver.saves.setItem(driver.key(preferenceKey), JSON.stringify(preferences));
  } catch {
    /* Optional UI preferences. */
  }
}
