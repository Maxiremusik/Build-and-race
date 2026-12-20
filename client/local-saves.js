import { writeChecked } from './web-storage.js';

// Only game saves pass through this store. Credentials and room tickets never do.
export const RECORDS = 'buildrace.records.v1';
export const TRACK = 'build-race:track:';
export const RESUME = 'buildrace.single.race.v2';
export const bytes = text => new TextEncoder().encode(text).length;

export function oldestGhosts(records) {
  return Object.values(records).filter(r => r?.samples?.length)
    .sort((a, b) => a.updated - b.updated);
}

// A failed write must still be visible to the next read, including a deletion
// or a new library entry. Keep only failed writes in the overlay.
export function createSaveStore(prefix, overlay, warn, temporary = false) {
  const unavailable = 'Browserspeicher gesperrt. Änderungen bleiben eventuell nur in dieser Sitzung.';
  const full = 'Browserspeicher voll. Änderungen bleiben eventuell nur in dieser Sitzung. Eigene Strecken als JSON sichern.';
  function read(key, fallback = null) {
    let raw;
    if (overlay.has(key)) raw = overlay.get(key);
    else if (!temporary) {
      try { raw = localStorage.getItem(prefix + key); }
      catch { warn(unavailable); }
    }
    if (raw == null) return fallback;
    try { return JSON.parse(raw) ?? fallback; }
    catch {
      warn('Beschädigter Speichereintrag wurde übersprungen.');
      return fallback;
    }
  }

  function keys(start) {
    const result = new Set();
    if (!temporary) {
      try {
        for (let i = 0; i < localStorage.length; i++) {
          const key = localStorage.key(i);
          if (key?.startsWith(prefix + start)) result.add(key.slice(prefix.length));
        }
      } catch { warn(unavailable); }
    }
    for (const [key, value] of overlay) {
      if (key.startsWith(start)) {
        if (value === null) result.delete(key);
        else result.add(key);
      }
    }
    return [...result];
  }

  function attempt(key, raw) {
    if (temporary) return false;
    try {
      writeChecked(localStorage, prefix + key, raw);
      overlay.delete(key);
      return true;
    } catch (error) {
      if (error?.name === 'QuotaExceededError' || /quota/i.test(error?.message)) return false;
      warn(unavailable);
      return null;
    }
  }

  // Never clear storage or evict a course or time. On a quota failure first
  // shrink the pending value, then make space in this driver's existing cache.
  function write(key, value, { makeSpace = true } = {}) {
    let raw = JSON.stringify(value);
    const saved = attempt(key, raw);
    if (saved) return true;
    if (makeSpace && !temporary && saved === false) {
      if (key.startsWith(TRACK) && value.preview) {
        value.preview = '';
        raw = JSON.stringify(value);
        if (attempt(key, raw)) return true;
      }
      for (const other of keys(TRACK)) {
        if (other === key) continue;
        const entry = read(other);
        if (!entry?.preview) continue;
        entry.preview = '';
        if (attempt(other, JSON.stringify(entry)) && attempt(key, raw)) return true;
      }
      const records = key === RECORDS ? value : read(RECORDS, {});
      for (const record of oldestGhosts(records)) {
        delete record.samples;
        if (key === RECORDS) raw = JSON.stringify(records);
        else if (!attempt(RECORDS, JSON.stringify(records))) continue;
        if (attempt(key, raw)) return true;
      }
      if (key === RESUME && (value.recording || value.completedRun?.inputs)) {
        const compact = { ...value, recording: undefined, completedRun: undefined };
        if (attempt(key, JSON.stringify(compact))) {
          warn('Serie ohne Replay gespeichert. Diese Fahrt kann nicht in die Rangliste.');
          return true;
        }
      }
      warn(full);
    }
    overlay.set(key, raw);
    return false;
  }

  function remove(key) {
    if (!attempt(key, null)) {
      overlay.set(key, null);
      if (!temporary) warn(unavailable);
    }
  }
  return { read, keys, write, remove };
}
