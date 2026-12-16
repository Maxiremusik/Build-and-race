import { sha256 } from '@noble/hashes/sha2.js';
import { bytesToHex } from '@noble/hashes/utils.js';
import { getPlatformProfile } from '../shared/platform.js';
import { writeChecked } from './web-storage.js';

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
  // never restore another driver's hints, sync or automatic publication.
  const promptOnly = !!account && !account.id && !account.choiceId;
  const temporary = promptOnly && !account.name;
  const namespace = account && !account.id ? 'br.cg.choices.' + scope + ':' : prefix;
  const key = purpose => namespace + (promptOnly ? 'buildrace.answered.v1.' : 'buildrace.allow.v1.') + purpose;
  const backupKey = purpose => cookies ? purpose : key(purpose);
  const backup = () => cookies ?? globalThis.window?.sessionStorage;

  function saved(purpose) {
    if (temporary) return;
    let primary, fallback;
    try { primary = localStorage.getItem(key(purpose)); } catch { /* Blocked. */ }
    if (primary === '0' || (promptOnly && primary)) return primary;
    try { fallback = backup()?.getItem(backupKey(purpose)); } catch { /* Blocked. */ }
    // A refusal made while storage was blocked must still win if an older
    // grant becomes readable again. An explicit change clears the backup.
    return fallback === '0' ? '0' : primary ?? fallback;
  }

  function choice(purpose) {
    if (session.has(purpose)) return session.get(purpose);
    if (promptOnly) return;
    const value = saved(purpose);
    if (value === '1' || value === '0') return value === '1';
  }

  function answered(purpose) {
    return choice(purpose) !== undefined || (promptOnly && saved(purpose) === 'answered');
  }

  function set(purpose, enabled) {
    session.set(purpose, enabled);
    if (temporary) return;
    const value = promptOnly ? 'answered' : enabled ? '1' : '0';
    const name = backupKey(purpose);
    let persistent = false;
    try {
      writeChecked(localStorage, key(purpose), value);
      persistent = true;
      try {
        const store = backup();
        if (store?.getItem(name) != null) store.removeItem(name);
      } catch { /* The primary choice is stored. */ }
    } catch {
      if (!enabled) {
        // Even at quota, try to remove a previous grant.
        try { writeChecked(localStorage, key(purpose), null); } catch { /* Storage blocked. */ }
      }
      try {
        writeChecked(backup(), name, value);
        persistent = !!cookies;
      } catch { /* Keep the in-memory answer. */ }
    }
    if (saved(purpose) === value) {
      if (!promptOnly) session.delete(purpose);
      if (persistent) return;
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
