import { createSaveStore } from './local-saves.js';
import { storageOptions } from './storage-options.js';

function memoryStorage() {
  const values = new Map();
  return {
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

// Keep unsaved edits across re-logins in the same tab. Never key a cache by
// display name, and never use a save identity for server authentication.
const pending = new Map();
const accountPrefix = id => 'br.cg.' + encodeURIComponent(id) + ':';
function createDriver(account, notify) {
  const temporary = !!account && !account.id;
  const privateSession = account ? memoryStorage() : null;
  const prefix = account?.id ? accountPrefix(account.id) : '';
  const overlay = temporary ? new Map() : pending.get(prefix) ?? new Map();
  if (!temporary) pending.set(prefix, overlay);
  let warning = '';
  function warn(message) {
    if (message !== warning) notify?.(message);
    warning = message;
  }
  const options = storageOptions(prefix, temporary, warn);
  const sessionHints = createSaveStore('', new Map(), warn, true);
  return {
    saves: createSaveStore(prefix, overlay, warn, temporary),
    options,
    sessionHints,
    get hints() { return options.allowed('hints') ? this.saves : sessionHints; },
    // An account without an ID only acquires its own cache after an explicit
    // sync. Keep any changes made before that choice and the live room identity.
    useSlot(slot) {
      this.slot = slot;
      const scope = accountPrefix('slot/' + slot);
      const changes = pending.get(scope) ?? new Map();
      for (const [key, raw] of overlay) changes.set(key, raw);
      overlay.clear();
      pending.set(scope, changes);
      this.saves = createSaveStore(scope, changes, warn);
    },
    get warning() { return warning; },
    clearWarning(message) { if (warning === message) warning = ''; },
    warn,
    changed() {},
    stop() {},
    flush() {},
    get credentials() { return privateSession ?? localStorage; },
    get tickets() { return privateSession ?? sessionStorage; },
    pendingWrite: Promise.resolve(),
    lifetime: new AbortController(),
    get choices() { return temporary ? privateSession : localStorage; },
    choicePrefix: prefix,
    publication: new AbortController(),
    publicationRevision: 0,
    runId: undefined,
    controlsLearned: false,
    seenTips: new Set(),
    sessionKey: undefined,
  };
}

export let driver = createDriver(null);
export function selectDriver(account, notify) {
  driver.lifetime.abort();
  driver.stop();
  driver = createDriver(account, notify);
}
