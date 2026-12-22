import { driver } from './driver.js';
import { TRACK, bytes } from './local-saves.js';
import { isTileType, validateTrack, versionOf } from '../shared/tiles.js';
import { randomId } from './identifiers.js';

// Tracks are separate records so a full device cannot leave a half-written index.
const draftKey = 'build-race:editor-draft:v1';
const preferenceKey = 'build-race:editor-preferences:v1';

export function readTrack(id) {
  if (!id || typeof id !== 'string') return;
  const entry = driver.saves.read(TRACK + id);
  if (entry?.id === id && validateTrack(entry.track, { playable: false }).ok) return entry;
  if (entry != null) driver.warn('Beschädigte Strecke wurde übersprungen.');
}

export function listTracks() {
  return driver.saves.keys(TRACK).map(key => readTrack(key.slice(TRACK.length)))
    .filter(Boolean).sort((a, b) => b.updated - a.updated);
}

export function saveTrack(track, { id, preview, expected } = {}) {
  const previous = id && driver.saves.read(TRACK + id);
  if (id && (!previous || expected !== (previous.revision ?? previous.updated)))
    return { conflict: true, saved: false };
  id ||= randomId();
  const entry = {
    id, name: track.name, theme: track.theme, updated: Date.now(),
    revision: randomId(), base: previous?.base,
    preview: preview && bytes(preview) <= 128 * 1024 ? preview : '',
    track,
  };
  const saved = driver.saves.write(TRACK + id, entry);
  driver.changed();
  return { ...entry, saved };
}
export function isLocalTrack(id, track) {
  const entry = readTrack(id);
  return !!entry && entry.track.name === track.name && versionOf(entry.track) === versionOf(track);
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
      !Number.isInteger(view.h) || !Number.isInteger(view.rot) || !isTileType(view.type)) {
    draft.view = {};
  } else {
    delete view.history;
  }
  return draft;
}
export function writeDraft(track, view, trackId) {
  return driver.saves.write(draftKey, { track, view, trackId, updated: Date.now() });
}
export function editorPreferences() {
  const prefs = driver.hints.read(preferenceKey, {});
  const tiles = ids => Array.isArray(ids) ? ids.filter(isTileType) : [];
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
