// Guest saves retain their existing keys. A portal user ID, when available,
// partitions local saves only. The server still issues an unrelated guest
// credential for each login. Neither names nor SDK IDs select credentials.
function memoryStorage() {
  const values = new Map();
  return {
    get length() { return values.size; },
    key: i => [...values.keys()][i],
    getItem: key => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
    removeItem: key => values.delete(key),
  };
}

function createDriver(account) {
  const temporary = account && !account.id ? memoryStorage() : null;
  const privateSession = account ? memoryStorage() : null;
  const prefix = account?.id ? 'br.cg.' + encodeURIComponent(account.id) + ':' : '';
  return {
    key: key => prefix + key,
    get saves() { return temporary ?? localStorage; },
    get credentials() { return privateSession ?? localStorage; },
    get tickets() { return privateSession ?? sessionStorage; },
    pendingWrite: Promise.resolve(),
    controlsLearned: false,
    sessionKey: undefined,
  };
}

const guest = createDriver(null);
export let driver = guest;
export function selectDriver(account) {
  driver = account ? createDriver(account) : guest;
}
