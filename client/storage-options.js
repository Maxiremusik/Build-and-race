import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { getPlatformProfile } from '../shared/platform.js';
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { writeChecked } from './web-storage.js';

// Keep the existing versioned publication key and its JSON booleans. A
// change in what is public must also invalidate the portal's backup answer.
export const PUBLICATION_CHOICE = 'publication.v' + PUBLICATION_VERSION;
const encode = (purpose, enabled) => purpose === PUBLICATION_CHOICE ? String(enabled) : enabled ? '1' : '0';

// Keep names and raw account IDs out of cookie headers. This is a local
// namespace, never a credential or a key for the CrazyGames Data Module.
function scopeFor(account) {
  if (!account) return 'guest';
  const scope = account.id ? 'id:' + account.id : account.choiceId
    ? 'client:' + account.choiceId : 'prompt:' + account.name;
  return bytesToHex(sha256(new TextEncoder().encode('buildrace.choices.v1:' + scope)).slice(0, 16));
}

// Cross-site frames can lose both Web Storage areas while the browser still
// supports cookies partitioned by the top-level site. Limit them to this entry
// path, so assets, the standalone site, APIs and sockets receive no choices.
function frameCookies(scope) {
  if (typeof window === 'undefined' || window === window.top ||
      window.location?.protocol !== 'https:' || getPlatformProfile() !== 'crazygames') return;
  const name = purpose => '__Secure-br-choice-v1-' + scope + '-' + purpose + '=';
  const write = (purpose, value, seconds) => {
    document.cookie = name(purpose) + value + '; Max-Age=' + seconds +
      '; Path=/crazygames; Secure; SameSite=None; Partitioned';
  };
  return {
    getItem(purpose) {
      const start = name(purpose);
      return document.cookie.split(/;\s*/).find(item => item.startsWith(start))?.slice(start.length) ?? null;
    },
    setItem: (purpose, value) => write(purpose, value, 31536000),
    removeItem: purpose => write(purpose, '', 0),
  };
}

export function storageOptions(prefix, account, warn) {
  const session = new Map();
  const scope = scopeFor(account);
  const cookies = frameCookies(scope);
  // A display name can only suppress an already answered prompt. It must
  // never restore another driver's permissions.
  const promptOnly = !!account && !account.id && !account.choiceId;
  const temporary = promptOnly && !account.name;
  const namespace = account && !account.id ? 'br.cg.choices.' + scope + ':' : prefix;
  function key(purpose) {
    if (promptOnly) return namespace + 'buildrace.answered.v1.' + purpose;
    if (purpose === PUBLICATION_CHOICE) return namespace + 'buildrace.' + purpose;
    return namespace + 'buildrace.allow.v1.' + purpose;
  }

  // Accessing the Web Storage objects themselves can throw. Try the tab
  // last, including in a portal where cookie writes are silently ignored.
  const tab = { storage: () => globalThis.window?.sessionStorage, key };
  const stores = [{ storage: () => localStorage, key }];
  if (cookies) stores.push({ storage: () => cookies, key: purpose => purpose });
  stores.push(tab);

  function saved(purpose) {
    if (temporary) return;
    const denied = encode(purpose, false);
    let first;
    for (const store of stores) {
      try {
        const value = store.storage()?.getItem(store.key(purpose));
        // A refusal still wins when an older grant becomes readable again.
        if (value === denied || (promptOnly && value)) return value;
        first ??= value;
      } catch { /* Blocked. */ }
    }
    return first;
  }

  function choice(purpose) {
    if (session.has(purpose)) return session.get(purpose);
    if (promptOnly) return;
    const value = saved(purpose);
    if (value === encode(purpose, true)) return true;
    if (value === encode(purpose, false)) return false;
  }

  function answered(purpose) {
    return choice(purpose) !== undefined || (promptOnly && saved(purpose) === 'answered');
  }

  function set(purpose, enabled) {
    session.set(purpose, enabled);
    if (temporary) return;
    const value = promptOnly ? 'answered' : encode(purpose, enabled);
    let written;
    for (const store of stores) {
      const name = store.key(purpose);
      try {
        const storage = store.storage();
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
          try { writeChecked(store.storage(), name, null); } catch { /* Blocked. */ }
        }
      }
    }
    if (saved(purpose) === value) {
      if (!promptOnly) session.delete(purpose);
      if (written && written !== tab) return;
    }
    warn('Speicherwahl nur für diese Sitzung geändert. Prüfe sie beim nächsten Start.');
  }

  // A clear() event has no key. Session-only choices never follow another tab.
  function affectedBy(purpose, event) {
    if (promptOnly || session.has(purpose)) return false;
    if (event.key !== null && event.key !== key(purpose)) return false;
    try { return event.storageArea === localStorage; }
    catch { return false; }
  }

  return { choice, answered, allowed: purpose => choice(purpose) === true, set, affectedBy };
}
