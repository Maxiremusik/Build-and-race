// Tracks are separate records so a full device cannot leave a half-written index.
const prefix = 'build-race:track:';
const draftKey = 'build-race:editor-draft:v1';
const preferenceKey = 'build-race:editor-preferences:v1';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

export function listTracks() {
  const tracks = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(prefix)) continue;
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
  localStorage.setItem(prefix + id, JSON.stringify(entry));
  return entry;
}
export function deleteTrack(id) {
  localStorage.removeItem(prefix + id);
}
export function readDraft() {
  const draft = read(draftKey, null);
  return draft?.track?.schema === 1 && Array.isArray(draft.track.tiles)
    ? draft
    : null;
}
export function writeDraft(track, view, trackId) {
  localStorage.setItem(
    draftKey,
    JSON.stringify({ track, view, trackId, updated: Date.now() }),
  );
}
export function clearDraft() {
  localStorage.removeItem(draftKey);
}
export function editorPreferences() {
  const prefs = read(preferenceKey, {});
  return {
    favorites: Array.isArray(prefs?.favorites) ? prefs.favorites : [],
    recent: Array.isArray(prefs?.recent) ? prefs.recent : [],
    introduced: prefs?.introduced === true,
  };
}
export function saveEditorPreferences(preferences) {
  try {
    localStorage.setItem(preferenceKey, JSON.stringify(preferences));
  } catch {
    /* Optional UI preferences. */
  }
}
