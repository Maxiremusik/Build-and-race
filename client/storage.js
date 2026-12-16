import { driver } from './driver.js';
import { TRACK, bytes } from './local-saves.js';
import { TILE_DEFS, validateTrack, versionOf } from '../shared/tiles.js';

// Tracks are separate records so a full device cannot leave a half-written index.
const draftKey = 'build-race:editor-draft:v1';
const preferenceKey = 'build-race:editor-preferences:v1';

export function listTracks() {
  const tracks = [];
  for (const key of driver.saves.keys(TRACK)) {
    const entry = driver.saves.read(key);
    if (typeof entry?.id === 'string' && key === TRACK + entry.id && validateTrack(entry.track, { playable: false }).ok)
      tracks.push(entry);
    else driver.warn('Beschädigte Strecke wurde übersprungen.');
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

export function saveTrack(track, { id, preview, expected } = {}) {
  const previous = id && driver.saves.read(TRACK + id);
  if (id && (!previous || expected !== (previous.revision ?? previous.updated)))
    return { conflict: true, saved: false };
  id ||= makeLocalId();
  const entry = {
    id, name: track.name, theme: track.theme, updated: Date.now(),
    revision: makeLocalId(), base: previous?.base,
    preview: preview && bytes(preview) <= 128 * 1024 ? preview : '',
    track,
  };
  const saved = driver.saves.write(TRACK + id, entry);
  driver.changed();
  return { ...entry, saved };
}
export function deleteTrack(id) {
  driver.saves.remove(TRACK + id);
}
export function isLocalTrack(id, track) {
  const entry = id && driver.saves.read(TRACK + id);
  return !!entry && entry.id === id && validateTrack(entry.track, { playable: false }).ok &&
    entry.track.name === track.name && versionOf(entry.track) === versionOf(track);
}
export function unsavedDraft() {
  const draft = readDraft();
  return draft && !isLocalTrack(draft.trackId, draft.track) ? draft : null;
}
export function readDraft() {
  const draft = driver.saves.read(draftKey);
  if (!draft || !validateTrack(draft.track, { playable: false }).ok) return null;
  const view = draft.view;
  if (!view || typeof view.search !== 'string' || !Array.isArray(view.selected) ||
      !Number.isInteger(view.h) || !Number.isInteger(view.rot) || !Object.hasOwn(TILE_DEFS, view.type)) {
    draft.view = {};
  } else {
    delete view.history;
  }
  return draft;
}
export function writeDraft(track, view, trackId) {
  return driver.saves.write(draftKey, { track, view, trackId, updated: Date.now() });
}
export function clearDraft() {
  driver.saves.remove(draftKey);
}
export function editorPreferences() {
  const prefs = driver.hints.read(preferenceKey, {});
  const tiles = ids => Array.isArray(ids) ? ids.filter(id => Object.hasOwn(TILE_DEFS, id)) : [];
  return { favorites: tiles(prefs.favorites), recent: tiles(prefs.recent), introduced: prefs.introduced === true };
}
export function saveEditorPreferences(preferences) {
  driver.hints.write(preferenceKey, preferences, { makeSpace: false });
}
export function rememberEditorIntro() {
  if (driver.sessionHints.read(preferenceKey)?.introduced !== true) return;
  // A late grant must not overwrite favorites saved before an earlier withdrawal.
  saveEditorPreferences({ ...editorPreferences(), introduced: true });
}
