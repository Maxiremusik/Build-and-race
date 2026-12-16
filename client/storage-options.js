import { writeChecked } from './web-storage.js';

// Permissions belong to this browser and driver. Neither a cloud document nor
// an old convenience value grants access. No stable account ID = session only.
export function storageOptions(prefix, temporary, warn) {
  const session = new Map();
  const key = purpose => prefix + 'buildrace.allow.v1.' + purpose;

  function choice(purpose) {
    if (session.has(purpose)) return session.get(purpose);
    if (temporary) return;
    try {
      const value = localStorage.getItem(key(purpose));
      if (value === '1' || value === '0') return value === '1';
    } catch { /* No persistent decision available. */ }
  }

  function set(purpose, enabled) {
    session.set(purpose, enabled);
    if (temporary) return;
    try {
      // Keep an explicit refusal distinct from a first visit.
      writeChecked(localStorage, key(purpose), enabled ? '1' : '0');
      session.delete(purpose);
    } catch {
      if (!enabled) {
        // Even at quota, try to remove a previous grant.
        try { writeChecked(localStorage, key(purpose), null); } catch { /* Session only. */ }
      }
      warn('Speicherwahl nur für diese Sitzung geändert. Prüfe sie beim nächsten Start.');
    }
  }

  // A clear() event has no key. Session-only choices never follow another tab.
  function affectedBy(purpose, event) {
    if (temporary || session.has(purpose)) return false;
    if (event.key !== null && event.key !== key(purpose)) return false;
    try { return event.storageArea === localStorage; }
    catch { return false; }
  }

  return { choice, allowed: purpose => choice(purpose) === true, set, affectedBy };
}
