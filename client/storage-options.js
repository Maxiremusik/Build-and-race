import { PUBLICATION_VERSION } from '../shared/publication.js';
import { writeChecked } from './web-storage.js';

// Publication uses a versioned key and JSON booleans for existing profiles.
export const PUBLICATION_CHOICE = 'publication.v' + PUBLICATION_VERSION;
const encode = (purpose, enabled) => purpose === PUBLICATION_CHOICE ? String(enabled) : enabled ? '1' : '0';

function key(purpose) {
  return purpose === PUBLICATION_CHOICE ? 'buildrace.' + purpose : 'buildrace.allow.v1.' + purpose;
}

export function storageOptions(warn) {
  const session = new Map();
  // Reading either storage object can itself throw.
  const tab = () => globalThis.window?.sessionStorage;
  const stores = [() => localStorage, tab];

  function saved(purpose) {
    const denied = encode(purpose, false);
    let first;
    for (const store of stores) {
      try {
        const value = store()?.getItem(key(purpose));
        // A refusal still wins when an older grant becomes readable again.
        if (value === denied) return value;
        first ??= value;
      } catch { /* Blocked. */ }
    }
    return first;
  }

  function choice(purpose) {
    if (session.has(purpose)) return session.get(purpose);
    const value = saved(purpose);
    if (value === encode(purpose, true)) return true;
    if (value === encode(purpose, false)) return false;
  }

  function answered(purpose) {
    return choice(purpose) !== undefined;
  }

  function set(purpose, enabled) {
    session.set(purpose, enabled);
    const name = key(purpose);
    const value = encode(purpose, enabled);
    let written;
    for (const store of stores) {
      try {
        const storage = store();
        if (!storage) continue;
        if (written) {
          if (storage.getItem(name) != null) storage.removeItem(name);
        } else {
          writeChecked(storage, name, value);
          written = store;
        }
      } catch {
        // Even at quota, try to remove a previous grant.
        if (!enabled) {
          try { writeChecked(store(), name, null); } catch { /* Blocked. */ }
        }
      }
    }
    if (saved(purpose) === value) {
      session.delete(purpose);
      if (written && written !== tab) return;
    }
    warn('Speicherwahl nur für diese Sitzung geändert. Prüfe sie beim nächsten Start.');
  }

  // A clear() event has no key. Session-only choices never follow another tab.
  function affectedBy(purpose, event) {
    if (session.has(purpose)) return false;
    if (event.key !== null && event.key !== key(purpose)) return false;
    try { return event.storageArea === localStorage; }
    catch { return false; }
  }

  return { choice, answered, allowed: purpose => choice(purpose) === true, set, affectedBy };
}
