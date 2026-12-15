import { createSaveStore } from './local-saves.js';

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
function createDriver(account, notify) {
  const temporary = !!account && !account.id;
  const privateSession = account ? memoryStorage() : null;
  const prefix = account?.id ? 'br.cg.' + encodeURIComponent(account.id) + ':' : '';
  const overlay = temporary ? new Map() : pending.get(prefix) ?? new Map();
  if (!temporary) pending.set(prefix, overlay);
  let warning = '';
  function warn(message) {
    if (message !== warning) notify?.(message);
    warning = message;
  }
  return {
    saves: createSaveStore(prefix, overlay, warn, temporary),
    get warning() { return warning; },
    warn,
    changed() {},
    stop() {},
    get credentials() { return privateSession ?? localStorage; },
    get tickets() { return privateSession ?? sessionStorage; },
    pendingWrite: Promise.resolve(),
    lifetime: new AbortController(),
    get choices() { return temporary ? privateSession : localStorage; },
    choicePrefix: prefix,
    publicationRevision: 0,
    runId: undefined,
    controlsLearned: false,
    sessionKey: undefined,
  };
}

export let driver = createDriver(null);
export function selectDriver(account, notify) {
  driver.lifetime.abort();
  driver.stop();
  driver = createDriver(account, notify);
}
