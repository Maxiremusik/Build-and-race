import { writeChecked } from './web-storage.js';

// Permissions belong to this browser and driver. Neither a cloud document nor
// an old convenience value grants access. No stable account ID = session only.
export function storageOptions(prefix, temporary, warn) {
  const session = new Map();
  const key = purpose => prefix + 'buildrace.allow.v1.' + purpose;

  function allowed(purpose) {
    if (session.has(purpose)) return session.get(purpose);
    if (temporary) return false;
    try { return localStorage.getItem(key(purpose)) === '1'; }
    catch { return false; }
  }

  function set(purpose, enabled) {
    session.set(purpose, enabled);
    if (temporary) return;
    try {
      // Absence means off. Revoking needs no extra space on a full device.
      writeChecked(localStorage, key(purpose), enabled ? '1' : null);
      session.delete(purpose);
    } catch {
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

  return { allowed, set, affectedBy };
}
