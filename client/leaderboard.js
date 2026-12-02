import { RULESET } from '../shared/physics.js';
import { formatDuration } from './sector-times.js';

export const boardTime = seconds => formatDuration(seconds).replace('.', ',');

let pendingSubmission = Promise.resolve();

async function readResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw Error(data?.error || 'Die Rangliste ist gerade nicht erreichbar.');
  return data;
}

async function request(path, body, signal) {
  const headers = { 'Content-Type': 'application/json' };
  try {
    const key = localStorage.getItem('br.guest');
    if (key) headers.Authorization = 'Bearer ' + key;
  } catch {}
  const response = await fetch('/api/leaderboard' + path, {
    method: 'POST', headers, body: JSON.stringify(body), signal,
  });
  const result = await readResponse(response);
  if (!Array.isArray(result.entries)) throw Error('Die Rangliste ist gerade nicht erreichbar.');
  if (result.guestKey) {
    try { localStorage.setItem('br.guest', result.guestKey); } catch {}
  }
  return result;
}

export function fetchBoard(track, mode = 'standard', signal, ruleset) {
  return request('/query', { track, mode, ruleset }, signal);
}

export async function fetchBoardReplay(id, signal) {
  const response = await fetch('/api/leaderboard/replay/' + encodeURIComponent(id), { signal });
  if (response.status === 404) throw Error('Diese Bestzeit wurde ersetzt. Öffne die Rangliste erneut, um die neue Fahrt anzusehen.');
  return readResponse(response);
}

export function submitRun(track, name, inputs, signal, { car, color } = {}) {
  // Consecutive local finishes must share the first allocated guest identity.
  const job = pendingSubmission.then(() =>
    request('', { track, name, inputs, ruleset: RULESET, car, color }, signal));
  pendingSubmission = job.catch(() => {});
  return job;
}
