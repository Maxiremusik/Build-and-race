// Only the deployment chooses whether the client uses the server.
export const backendEnabled = globalThis.document?.documentElement?.dataset.backend !== 'solo';
let scene = new AbortController();

export function cancelGameRequests() {
  scene.abort();
  scene = new AbortController();
}

export function requireBackend() {
  if (!backendEnabled) throw Error('Onlinefunktionen sind ausgeschaltet.');
}

// Capture the scene before a hash computation or a queued guest write.
export function requestSignal(signal, timeout = 8000) {
  return AbortSignal.any([scene.signal, AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]);
}

// Invitation parameters never select a server.
export async function apiFetch(resource, options = {}) {
  requireBackend();
  const url = new URL('/api/' + resource, location.origin);
  const signal = options.signal ?? requestSignal();
  signal.throwIfAborted();
  return fetch(url, {
    ...options, signal, mode: 'same-origin', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
}

export function roomUrl() {
  requireBackend();
  const url = new URL('/ws', location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url;
}
