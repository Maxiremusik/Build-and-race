import { validateTrack } from '../shared/tiles.js';
import { driver } from './driver.js';
import { bytes, RECORDS, TRACK } from './local-saves.js';
import { filterPreference, preferenceKeys } from './preferences.js';
import { mergeSeries } from './series.js';
import { mergeFinished, readRecords } from './progress.js';
import { listTracks } from './storage.js';
import { randomId } from './identifiers.js';

// The SDK limit applies to its serialized key/value dictionary, including
// quotes and escapes. Leave headroom for SDK metadata.
const limit = 900 * 1024;
const trackBudget = 320 * 1024;
const unavailable = 'CrazyGames-Speicherung nicht verfügbar. Du spielst lokal.';
const offline = 'CrazyGames-Speicherung nicht verfügbar. Änderungen bleiben auf diesem Gerät.';
const overflow = 'CrazyGames-Speicher voll. Nicht synchronisierte Daten bleiben auf diesem Gerät.';
const invalid = 'Unbekannter oder beschädigter CrazyGames-Spielstand. Er wurde nicht überschrieben.';
const object = v => v && typeof v === 'object' && !Array.isArray(v);
const validId = id => typeof id === 'string' && /^[A-Za-z0-9_-]{1,80}$/.test(id);
const timestamp = n => Number.isSafeInteger(n) && n >= 0 ? n : 0;

function read(data) {
  const raw = data.read();
  if (raw === null) return { raw, doc: { version: 1, records: {}, tracks: [] } };
  const doc = JSON.parse(raw);
  if (doc?.version !== 1 || !object(doc.records) || !Array.isArray(doc.tracks) ||
      (doc.finished !== undefined && (!Array.isArray(doc.finished) || !doc.finished.every(validId))) ||
      (doc.slot !== undefined && !validId(doc.slot)) ||
      preferenceKeys.some(key => doc[key] !== undefined &&
        (!object(doc[key]) || !Object.keys(filterPreference(key, doc[key])).length)) ||
      doc.tracks.some(t => !validId(t?.id) || !validId(t.revision) ||
        !validateTrack(t.track, { playable: false }).ok) ||
      new Set(doc.tracks.map(t => t.id)).size !== doc.tracks.length ||
      Object.keys(readRecords(doc.records, false)).length !== Object.keys(doc.records).length)
    throw new SyntaxError(invalid);
  return { raw, doc };
}

function mergePreferences(doc, result) {
  for (const key of preferenceKeys) {
    const localKey = 'buildrace.' + key;
    const local = driver.saves.read(localKey);
    const remote = doc[key];
    const newer = remote && (!local || timestamp(remote.updated) > timestamp(local.updated));
    const source = newer ? remote : local;
    const clean = filterPreference(key, source);
    if (!Object.keys(clean).length) continue;
    result[key] = { ...clean, updated: timestamp(source.updated) };
    if (newer) driver.saves.write(localKey, result[key]);
    if (key === 'race-series-2' && clean.mapId === 'custom') {
      const selectedKey = 'buildrace.selected-course-2';
      const id = newer ? doc.selectedTrack : driver.saves.read(selectedKey);
      if (validId(id)) {
        result.selectedTrack = id;
        if (newer) driver.saves.write(selectedKey, id);
      }
    }
  }
}

function mergeRecords(doc, result) {
  const records = readRecords();
  const remote = readRecords(doc.records, false);
  // Union before choosing the fastest record, including legacy official
  // times on either device that a faster custom copy would replace.
  const finished = mergeFinished(records, doc.finished, remote);
  if (finished.length) result.finished = finished;
  let changed = false;
  for (const [key, record] of Object.entries(remote)) {
    const old = records[key];
    if (!old || record.time < old.time) {
      records[key] = record;
      changed = true;
    } else if (record.time === old.time && !old.splits.length && record.splits.length) {
      old.splits = record.splits;
      changed = true;
    }
  }
  if (changed) driver.saves.write(RECORDS, records);
  return readRecords(records, false);
}

function trackData({ id, revision, parent, updated, track }) {
  return { id, revision, parent: validId(parent) ? parent : undefined, updated: timestamp(updated), track };
}

// base is the last revision seen in the SDK, held only on this device.
// Never resolve concurrent edits by comparing the devices' clocks.
function mergeTracks(remote) {
  const local = new Map(listTracks().map(t => [t.id, t]));
  const tracks = new Map(remote.map(t => [t.id, trackData(t)]));
  for (const other of tracks.values()) {
    const entry = local.get(other.id);
    if (entry?.revision === other.revision) {
      if (entry.base !== other.revision)
        driver.saves.write(TRACK + entry.id, { ...entry, base: other.revision });
      continue;
    }
    // The SDK may have acknowledged a local write but not yet backed it up
    // when the tab closed. A previous revision must not undo that edit.
    if (entry && (entry.base === other.revision || entry.parent === other.revision)) continue;
    if (entry && (!entry.base || entry.revision !== entry.base || other.parent !== entry.revision)) {
      // Save the local fork before replacing the shared ID. A retried write
      // after a crash produces the same copy instead of another duplicate.
      const id = 'copy-' + (entry.revision || randomId());
      const name = entry.track.name.slice(0, 62) + ' (Konfliktkopie)';
      const copy = { ...entry, id, name, track: { ...entry.track, name }, base: undefined };
      if (!driver.saves.write(TRACK + id, copy)) continue;
      local.set(id, copy);
      driver.warn('Strecke auf zwei Geräten geändert. Beide Fassungen stehen in der Bibliothek (Konfliktkopie).');
    }
    const { name, theme } = other.track;
    driver.saves.write(TRACK + other.id, { ...other, name, theme, base: other.revision, preview: '' });
    local.delete(other.id);
  }
  const uploaded = [];
  let size = bytes(JSON.stringify([...tracks.values()]));
  for (const entry of local.values()) {
    const before = tracks.get(entry.id);
    if (before?.revision === entry.revision) continue;
    if (before && before.revision !== entry.base && before.revision !== entry.parent) continue;
    if (!validId(entry.id)) continue;
    if (!validId(entry.revision)) entry.revision = randomId();
    entry.parent = before?.revision;
    const next = trackData(entry);
    const total = size + bytes(JSON.stringify(next)) + 1 - (before ? bytes(JSON.stringify(before)) + 1 : 0);
    if (total > trackBudget) {
      driver.warn('Streckenlimit für CrazyGames erreicht. Weitere Strecken bleiben auf diesem Gerät.');
      continue;
    }
    size = total;
    tracks.set(entry.id, next);
    uploaded.push(entry);
  }
  return { tracks: [...tracks.values()], uploaded };
}

function reconcile(data, slot, { raw, doc }, commit) {
  if (doc.slot !== undefined && doc.slot !== slot) throw new SyntaxError(invalid);
  const result = { version: 1, slot };
  mergePreferences(doc, result);
  mergeSeries(doc, result);
  result.records = mergeRecords(doc, result);
  const { tracks, uploaded } = mergeTracks(doc.tracks);
  result.tracks = tracks;
  if (!tracks.some(t => t.id === result.selectedTrack)) delete result.selectedTrack;
  let value = JSON.stringify(result);
  if (value === raw || (!raw && !slot && !result.series && !result.finished && !tracks.length && !Object.keys(result.records).length &&
      !preferenceKeys.some(key => result[key]))) return;
  if (!commit) return driver.changed();
  const size = serialized => data.reservedBytes + bytes(JSON.stringify({ [data.key]: serialized }));
  if (size(value) > limit) {
    // Preserve the remote library and update existing times first. If even
    // that cannot fit, leave the entire previous SDK document untouched.
    driver.warn(overflow);
    uploaded.length = 0;
    result.tracks = doc.tracks.map(trackData);
    const records = result.records;
    result.records = Object.fromEntries(Object.keys(doc.records).map(key => [key, records[key]]));
    if (!result.tracks.some(t => t.id === result.selectedTrack)) delete result.selectedTrack;
    let budget = limit - size(JSON.stringify(result));
    const empty = size('{}');
    let separator = Object.keys(result.records).length ? 1 : 0;
    for (const [key, record] of Object.entries(records)) {
      if (Object.hasOwn(result.records, key)) continue;
      // Count the escaped property inside the SDK string, plus a comma after
      // the first record. The enclosing object is already in the budget.
      const cost = size(JSON.stringify({ [key]: record })) - empty + separator;
      if (cost <= budget) {
        budget -= cost;
        separator = 1;
        result.records[key] = record;
      }
    }
    value = JSON.stringify(result);
    if (value === raw || size(value) > limit) return;
  }
  data.write(value);
  // Don't mark local revisions as shared after quota errors or interruption.
  for (const entry of uploaded)
    driver.saves.write(TRACK + entry.id, { ...entry, base: entry.revision });
}

// Bind sync to the current driver. Check again on every flush (including
// pagehide) in case another tab revoked permission or cleared site data.
export function syncProgress(platform) {
  const owner = driver;
  owner.stop();
  const allowed = () => driver === owner && owner.options.allowed('sync');
  if (!allowed()) return;
  const { account } = platform.state;
  let data, timer, retried = false;

  // A transient SDK failure need not trigger a browser "online" event.
  // Retry once, then wait for another edit, reconnect or page hide.
  function retry(message) {
    owner.warn(message);
    if (retried) return;
    retried = true;
    timer ??= setTimeout(owner.flush, 3000);
  }

  // Keep the retry hooks even when the module or the first account read is
  // unavailable. Never choose a local slot until the SDK has identified it.
  function update(commit) {
    if (!allowed()) return owner.stop();
    try {
      data ??= platform.progressData(allowed);
      if (!data) return retry(unavailable);
      const snapshot = read(data);
      if (!allowed()) return;
      if (account && !account.id && !owner.slot) owner.useSlot(snapshot.doc.slot ?? randomId());
      reconcile(data, owner.slot, snapshot, commit);
      retried = false;
      owner.clearWarning(unavailable);
      owner.clearWarning(offline);
    } catch (error) {
      if (!allowed()) return;
      if (error instanceof SyntaxError) owner.warn(invalid);
      else if (error?.name === 'QuotaExceededError' || ['dataLimitExcedeed', 'dataLimitExceeded'].includes(error?.code))
        owner.warn(overflow);
      else retry(offline);
    }
  }
  owner.flush = function flush() {
    if (owner.flush !== flush) return;
    clearTimeout(timer);
    timer = undefined;
    update(true);
  };
  owner.changed = () => { timer ??= setTimeout(owner.flush, 1000); };
  owner.stop = () => {
    clearTimeout(timer);
    owner.changed = owner.flush = owner.stop = () => {};
  };
  update(false);
}
