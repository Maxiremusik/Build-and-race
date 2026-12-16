import { sha256 } from '@noble/hashes/sha2.js';
import { tr } from './i18n.js';
import { runIdentity } from './publication.js';
import { driver } from './driver.js';
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { versionOf } from '../shared/tiles.js';
import { RULESET } from '../shared/physics.js';
import { apiFetch, requestSignal } from './backend.js';
import { guestRequest } from './guest-api.js';
import { formatDuration } from './sector-times.js';

export const boardTime = seconds => formatDuration(seconds);

export function rulesLabel(ruleset) {
  if (ruleset === RULESET) return '';
  return ' · ' + (typeof ruleset === 'string' && /^br-[a-z0-9-]+-v\d+$/.test(ruleset)
    ? tr('Frühere Physik') + ' (' + ruleset + ')' : tr('Regelstand unbekannt'));
}

async function readResponse(response) {
  const data = await response.json().catch(() => null);
  if (!response.ok || !data) throw Error(data?.error || 'Die Rangliste ist gerade nicht erreichbar.');
  return data;
}

async function request(path, body, signal, automatic = false) {
  const result = await guestRequest('leaderboard' + path, body, signal, !path, automatic);
  if (!Array.isArray(result.entries)) throw Error('Die Rangliste ist gerade nicht erreichbar.');
  return result;
}

export async function fetchBoard(track, signal) {
  // Even a private editor draft can look up a board without sending its name or tiles.
  const owner = driver;
  signal = requestSignal(signal);
  const bytes = new TextEncoder().encode(versionOf(track));
  const digest = crypto.subtle
    ? new Uint8Array(await crypto.subtle.digest('SHA-256', bytes))
    : sha256(bytes);
  const layout = Array.from(digest, byte => byte.toString(16).padStart(2, '0')).join('');
  if (owner !== driver) throw Error('Fahrerprofil gewechselt.');
  return request('?layout=' + layout, undefined, signal);
}

export async function fetchBoardReplay(id, signal) {
  signal = requestSignal(AbortSignal.any([signal, driver.lifetime.signal].filter(Boolean)));
  const response = await apiFetch('leaderboard/replay/' + encodeURIComponent(id), { signal });
  if (response.status === 404) throw Error('Diese Bestzeit wurde ersetzt. Öffne die Rangliste erneut, um die neue Fahrt anzusehen.');
  const data = await readResponse(response);
  signal.throwIfAborted();
  return data;
}

export function submitRun(track, name, inputs, signal, { car, color, marker, automatic } = {}) {
  if (marker !== runIdentity()) throw Error('Fahrerprofil gewechselt.');
  return request('', { publication: PUBLICATION_VERSION, track, name, inputs, ruleset: RULESET, car, color }, signal, automatic);
}
