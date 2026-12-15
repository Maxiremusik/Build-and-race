import { driver } from './driver.js';
import { canPublish } from './publication.js';
import { apiFetch } from './backend.js';

// The first successful write assigns the guest key for votes, publications and runs.
export function guestKey(owner = driver) {
  try { return owner.sessionKey || owner.credentials.getItem('br.guest'); }
  catch { return owner.sessionKey; }
}

export function rememberGuest(key, owner = driver) {
  if (!key) return;
  try {
    owner.credentials.setItem('br.guest', key);
    owner.sessionKey = undefined;
  } catch {
    owner.sessionKey = key;
    owner.warn('Deine Gastkennung bleibt nur für diese Sitzung erhalten.');
  }
}

export function guestRequest(path, body, signal, write = false) {
  const owner = driver;
  const initialKey = guestKey(owner);
  async function send() {
    if (owner !== driver) throw new Error('Fahrerprofil gewechselt.');
    // The first guest write can keep subsequent uploads queued across a revocation.
    if (body?.publication && !canPublish(owner)) throw Error('Keine Veröffentlichung.');
    const headers = {};
    const key = guestKey(owner);
    if (initialKey && key !== initialKey) throw new Error('Fahrerprofil gewechselt.');
    if (key) headers.Authorization = 'Bearer ' + key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await apiFetch(path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body),
      signal: signal ? AbortSignal.any([signal, owner.lifetime.signal]) : owner.lifetime.signal,
    });
    const data = await response.json().catch(() => null);
    if (!response.ok || !data) throw Error(data?.error || 'Spielserver derzeit nicht erreichbar.');
    if (owner !== driver) throw new Error('Fahrerprofil gewechselt.');
    rememberGuest(data.guestKey, owner);
    return data;
  }
  if (!write) return send();
  const job = owner.pendingWrite.then(send);
  owner.pendingWrite = job.catch(() => {});
  return job;
}
