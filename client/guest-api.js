import { driver } from './driver.js';
import { autoShare, canPublish, resetRecordingOwner, setPublication } from './publication.js';
import { apiFetch, requestSignal } from './backend.js';
import { writeChecked } from './web-storage.js';

// The first successful write assigns the guest key for votes, publications and runs.
export function guestKey(owner = driver) {
  if (owner.sessionKey !== undefined) return owner.sessionKey;
  try { return owner.credentials.getItem('br.guest'); }
  catch { return owner.sessionKey; }
}

export function rememberGuest(key, owner = driver) {
  if (!key) return;
  try {
    writeChecked(owner.credentials, 'br.guest', key);
    owner.sessionKey = undefined;
  } catch {
    owner.sessionKey = key;
    owner.warn('Deine Gastkennung bleibt nur für diese Sitzung erhalten.');
  }
}

export function forgetDeletedGuest(owner, key) {
  if (!key || owner !== driver || guestKey(owner) !== key) return;
  try {
    writeChecked(owner.credentials, 'br.guest', null);
    owner.sessionKey = undefined;
  } catch { owner.sessionKey = null; }
  resetRecordingOwner();
  setPublication(false);
}

// The public room list has no personalized fields.
export async function publicRequest(path, signal) {
  const combined = requestSignal(AbortSignal.any([signal, driver.lifetime.signal].filter(Boolean)));
  const response = await apiFetch(path, { signal: combined });
  if (!response.ok) throw Error('Spielserver derzeit nicht erreichbar.');
  const data = await response.json();
  combined.throwIfAborted();
  return data;
}

export function guestRequest(path, body, signal, write = false, automatic = false) {
  const owner = driver;
  const initialKey = guestKey(owner);
  const revision = owner.publicationRevision;
  const signals = [owner.lifetime.signal];
  if (signal) signals.push(signal);
  if (body?.publication) signals.push(owner.publication.signal);
  const deadline = requestSignal(AbortSignal.any(signals), path === 'leaderboard' ? 50000 : 8000);

  function check() {
    if (owner !== driver || (initialKey && initialKey !== guestKey(owner))) throw Error('Fahrerprofil gewechselt.');
    if (body?.publication) {
      const allowed = automatic ? path === 'leaderboard' && autoShare(owner, revision) : canPublish(owner, revision);
      if (!allowed) throw Error('Keine Veröffentlichung.');
    }
    deadline.throwIfAborted();
  }
  async function send(resource, payload) {
    check();
    const headers = {};
    const key = guestKey(owner);
    if (key) headers.Authorization = 'Bearer ' + key;
    if (payload !== undefined) headers['Content-Type'] = 'application/json';
    const response = await apiFetch(resource, {
      method: payload === undefined ? 'GET' : 'POST', headers, body: JSON.stringify(payload), signal: deadline,
    });
    const data = await response.json().catch(() => null);
    check();
    if (write && data?.guestKey && key !== guestKey(owner)) throw Error('Fahrerprofil gewechselt.');
    if (response.status === 401) forgetDeletedGuest(owner, key);
    if (!response.ok || !data) throw Error(data?.error || 'Spielserver derzeit nicht erreichbar.');
    if (write) rememberGuest(data.guestKey, owner);
    return data;
  }
  async function execute() {
    // A lost response to the first upload must not create a second ranked
    // driver. Reserve the identity before sending any inputs. Retried runs
    // then hit the same unique best_runs key and retain their replay ID.
    if (path === 'leaderboard' && write && !guestKey(owner)) {
      await send('community/guest', { publication: body.publication });
      if (!guestKey(owner)) throw Error('Spielserver derzeit nicht erreichbar.');
    }
    return send(path, body);
  }
  if (!write) return execute();
  const job = owner.pendingWrite.then(execute);
  owner.pendingWrite = job.catch(() => {});
  return job;
}
