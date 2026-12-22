import { createSaveStore } from './local-saves.js';
import { storageOptions } from './storage-options.js';

function createDriver(notify) {
  let warning = '';
  function warn(message) {
    if (message !== warning) notify?.(message);
    warning = message;
  }
  const options = storageOptions(warn);
  const sessionHints = createSaveStore(warn, true);
  return {
    saves: createSaveStore(warn),
    options,
    sessionHints,
    get hints() { return options.allowed('hints') ? this.saves : sessionHints; },
    get warning() { return warning; },
    warn,
    pendingWrite: Promise.resolve(),
    lifetime: new AbortController(),
    publication: new AbortController(),
    publicationRevision: 0,
    runId: undefined,
    controlsLearned: false,
    seenTips: new Set(),
    sessionKey: undefined,
  };
}

export let driver = createDriver();
export function startDriver(notify) {
  driver.lifetime.abort();
  driver = createDriver(notify);
}
