// The embedding page, <base> and invitation parameters never select a server.
export function apiFetch(resource, options) {
  const url = new URL('/api/' + resource, location.origin);
  return fetch(url, {
    ...options, mode: 'same-origin', redirect: 'error', credentials: 'omit', referrerPolicy: 'no-referrer',
  });
}

export function roomUrl() {
  const url = new URL('/ws', location.origin);
  url.protocol = url.protocol === 'https:' ? 'wss:' : 'ws:';
  return url;
}
