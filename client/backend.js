// Selected by the deployment, never by a query parameter or a parent frame.
// The SDK can further restrict this session, but cannot enable a disabled backend.
import { getPlatformProfile } from '../shared/platform.js';

const mode = globalThis.document?.documentElement?.dataset.backend;
export let backendEnabled = mode !== 'solo' && !(mode === 'web-only' && getPlatformProfile() === 'crazygames');
let scene = new AbortController();

export function cancelGameRequests() {
  scene.abort();
  scene = new AbortController();
}

export function disableBackend() {
  backendEnabled = false;
  cancelGameRequests();
}

export function requireBackend() {
  if (!backendEnabled) throw Error('Onlinefunktionen sind ausgeschaltet.');
}

// Capture the scene before a hash computation or a queued guest write.
export function requestSignal(signal, timeout = 8000) {
  return AbortSignal.any([scene.signal, AbortSignal.timeout(timeout), ...(signal ? [signal] : [])]);
}

// The embedding page, <base> and invitation parameters never select a server.
export async function apiFetch(resource, options = {}) {
  requireBackend();
  const url = new URL('/api/' + resource, location.origin);
  const signal = options.signal ?? requestSignal();
  signal.throwIfAborted();
  return fetch(url, {
    ...options, signal, mode: 'same-origin', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
}

// Both entries can request public notices without guest credentials.
export function legalFetch(page, signal, language = 'de') {
  const suffix = language === 'en' ? '?lang=en' : '';
  const deadline = requestSignal(signal);
  if (backendEnabled) return apiFetch(page + suffix, { signal: deadline });
  return fetch('/' + page + '.json' + suffix, {
    signal: deadline, mode: 'same-origin', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
}

export function roomUrl() {
  requireBackend();
  const url = new URL('/ws', location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url;
}
