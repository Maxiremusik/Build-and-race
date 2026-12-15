import { PUBLICATION_VERSION } from '../shared/publication.js';
import { versionOf } from '../shared/tiles.js';
import { recordingOwner } from './publication.js';
import { RULESET } from '../shared/physics.js';
import { apiFetch } from './backend.js';
import { guestRequest } from './guest-api.js';
import { formatDuration } from './sector-times.js';

export const boardTime = seconds => formatDuration(seconds);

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

export async function fetchBoard(track, mode = 'standard', signal) {
  // Looking at a board must not upload a private course or its title.
  const bytes = new TextEncoder().encode(versionOf(track));
  // Web Crypto is absent on HTTP LAN addresses used for local tablet testing.
  const digest = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    : (await import('@noble/hashes/sha2.js')).sha256(bytes);
  const layout = Array.from(digest, n => n.toString(16).padStart(2, '0')).join('');
  return request('/query', { layout, mode }, signal);
}

export async function fetchBoardReplay(id, signal) {
  const response = await apiFetch('leaderboard/replay/' + encodeURIComponent(id), { signal });
  if (response.status === 404) throw Error('Diese Bestzeit wurde ersetzt. Öffne die Rangliste erneut, um die neue Fahrt anzusehen.');
  return readResponse(response);
}

export function submitRun(track, name, inputs, signal, { car, color, marker } = {}) {
  if (marker !== recordingOwner()) throw Error('Fahrerprofil gewechselt.');
  return request('', { track, name, inputs, ruleset: RULESET, car, color, publication: PUBLICATION_VERSION }, signal);
}
