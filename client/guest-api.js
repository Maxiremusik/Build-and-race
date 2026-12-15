import { apiFetch } from './backend.js';

// The first successful write assigns the guest key for votes, publications and runs.
let pendingWrite = Promise.resolve();
let sessionKey;

export function guestKey() {
  try { return sessionKey || localStorage.getItem('br.guest'); }
  catch { return sessionKey; }
}

export function rememberGuest(key) {
  if (!key) return;
  try {
    localStorage.setItem('br.guest', key);
    sessionKey = undefined;
  } catch { sessionKey = key; }
}

export function guestRequest(path, body, signal, write = false) {
  async function send() {
    const headers = {};
    const key = guestKey();
    if (key) headers.Authorization = 'Bearer ' + key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await apiFetch(path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body), signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Error(data?.error || 'Spielserver derzeit nicht erreichbar.');
    rememberGuest(data.guestKey);
    return data;
  }
  if (!write) return send();
  const job = pendingWrite.then(send);
  pendingWrite = job.catch(() => {});
  return job;
}
