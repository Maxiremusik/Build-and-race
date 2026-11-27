import { RULESET } from '../shared/physics.js';

let pendingSubmission = Promise.resolve();

async function request(path, body, signal) {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const key = localStorage.getItem('br.guest');
    if (key) headers.Authorization = 'Bearer ' + key;
  } catch {}
  const response = await fetch('/api/leaderboard' + path, {
    method: 'POST', headers, body: JSON.stringify(body), signal,
  });
  const result = await response.json().catch(() => null);
  if (!response.ok || !result || !Array.isArray(result.entries))
    throw Error(result?.error || 'Die Rangliste ist gerade nicht erreichbar.');
  if (result.guestKey) {
    try { localStorage.setItem('br.guest', result.guestKey); } catch {}
  }
  return result;
}

export function fetchBoard(track, mode = 'standard', signal) {
  return request('/query', { track, mode }, signal);
}

export function submitRun(track, name, inputs, signal) {
  // Consecutive local finishes must share the first allocated guest identity.
  const job = pendingSubmission.then(() =>
    request('', { track, name, inputs, ruleset: RULESET }, signal));
  pendingSubmission = job.catch(() => {});
  return job;
}
