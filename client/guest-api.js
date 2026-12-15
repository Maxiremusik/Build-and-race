import { driver } from './driver.js';
import { canPublish, resetRecordingOwner, setPublication } from './publication.js';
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

export function forgetDeletedGuest(owner, key) {
  if (!key || owner !== driver || guestKey(owner) !== key) return;
  owner.sessionKey = undefined;
  try { owner.credentials.removeItem('br.guest'); } catch {}
  resetRecordingOwner();
  setPublication(false);
}

// The public room list has no personalized fields.
export async function publicRequest(path) {
  const response = await apiFetch(path, { signal: driver.lifetime.signal });
  if (!response.ok) throw Error('Spielserver derzeit nicht erreichbar.');
  return response.json();
}

export function guestRequest(path, body, signal, write = false) {
  const owner = driver;
  const initialKey = guestKey(owner);
  const revision = owner.publicationRevision;
  async function send() {
    if (owner !== driver) throw new Error('Fahrerprofil gewechselt.');
    // The first guest write can keep subsequent uploads queued across a revocation.
    if (body?.publication && !canPublish(owner, revision)) throw Error('Keine Veröffentlichung.');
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
    if (response.status === 401) forgetDeletedGuest(owner, key);
    if (!response.ok || !data) throw Error(data?.error || 'Spielserver derzeit nicht erreichbar.');
    if (owner !== driver || (write && data.guestKey && key !== guestKey(owner))) throw new Error('Fahrerprofil gewechselt.');
    if (write) rememberGuest(data.guestKey, owner);
    return data;
  }
  if (!write) return send();
  const job = owner.pendingWrite.then(send);
  owner.pendingWrite = job.catch(() => {});
  return job;
}
