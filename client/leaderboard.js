import { RULESET } from '../shared/physics.js';
import { apiFetch } from './backend.js';
import { guestRequest } from './guest-api.js';
import { formatDuration } from './sector-times.js';

export const boardTime = seconds => formatDuration(seconds).replace('.', ',');

async function readResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw Error(data?.error || 'Die Rangliste ist gerade nicht erreichbar.');
  return data;
}

async function request(path, body, signal) {
  const result = await guestRequest('leaderboard' + path, body, signal, !path);
  if (!Array.isArray(result.entries)) throw Error('Die Rangliste ist gerade nicht erreichbar.');
  return result;
}

export function fetchBoard(track, mode = 'standard', signal) {
  return request('/query', { track, mode }, signal);
}

export async function fetchBoardReplay(id, signal) {
  const response = await apiFetch('leaderboard/replay/' + encodeURIComponent(id), { signal });
  if (response.status === 404) throw Error('Diese Bestzeit wurde ersetzt. Öffne die Rangliste erneut, um die neue Fahrt anzusehen.');
  return readResponse(response);
}

export function submitRun(track, name, inputs, signal, { car, color } = {}) {
  return request('', { track, name, inputs, ruleset: RULESET, car, color }, signal);
}
