import { canPublish, choosePublication, resetRecordingOwner } from './publication.js';
import { driver } from './driver.js';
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

// An operator has deleted this credential. Start the next public action with
// a fresh choice. In particular, never retry the failed run as another guest.
export function forgetDeletedGuest(owner, key) {
  if (!key || owner !== driver || guestKey(owner) !== key) return;
  owner.sessionKey = undefined;
  try { owner.credentials.removeItem('br.guest'); } catch {}
  resetRecordingOwner();
  choosePublication(false);
}

export function guestRequest(path, body, signal, write = false) {
  const owner = driver;
  const revision = owner.publicationRevision;
  const originalKey = guestKey(owner);
  async function send() {
    if (owner !== driver) throw new Error('Fahrerprofil gewechselt.');
    // Recheck after waiting behind an earlier guest write.
    if (body?.publication && !canPublish(owner, revision)) throw Error('Freigabe erforderlich.');
    const headers = {};
    const key = guestKey(owner);
    if (originalKey && key !== originalKey) throw Error('Fahrerprofil gewechselt.');
    if (key) headers.Authorization = 'Bearer ' + key;
    if (body !== undefined) headers['Content-Type'] = 'application/json';
    const response = await apiFetch(path, {
      method: body === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(body), signal,
    });
    const data = await response.json().catch(() => null);
    if (response.status === 401) forgetDeletedGuest(owner, key);
    if (!response.ok || !data) throw Error(data?.error || 'Spielserver derzeit nicht erreichbar.');
    if (owner !== driver || (data.guestKey && key !== guestKey(owner))) throw Error('Fahrerprofil gewechselt.');
    rememberGuest(data.guestKey, owner);
    return data;
  }
  if (!write) return send();
  const job = owner.pendingWrite.then(send);
  owner.pendingWrite = job.catch(() => {});
  return job;
}
