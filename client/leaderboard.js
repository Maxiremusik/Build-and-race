import { requirePublication } from './publication.js';
import { driver } from './driver.js';
import { PUBLICATION_VERSION } from '../shared/publication.js';
import { COURSES, getCourse } from '../shared/courses.js';
import { versionOf } from '../shared/tiles.js';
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
  // Even a private editor draft can look up a board without sending its name or tiles.
  const owner = driver;
  const version = versionOf(track);
  if (!crypto.subtle) {
    // LAN development over HTTP may not provide Web Crypto.
    const course = COURSES.find(c => versionOf(getCourse(c.id)) === version);
    if (!course) throw Error('Die Rangliste ist gerade nicht erreichbar.');
    return request('?course=' + course.id + '&mode=' + encodeURIComponent(mode), undefined, signal);
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(version));
  const layout = Array.from(new Uint8Array(digest), byte => byte.toString(16).padStart(2, '0')).join('');
  if (owner !== driver) throw Error('Fahrerprofil gewechselt.');
  return request('?layout=' + layout + '&mode=' + encodeURIComponent(mode), undefined, signal);
}

export async function fetchBoardReplay(id, signal) {
  const response = await apiFetch('leaderboard/replay/' + encodeURIComponent(id), { signal });
  if (response.status === 404) throw Error('Diese Bestzeit wurde ersetzt. Öffne die Rangliste erneut, um die neue Fahrt anzusehen.');
  return readResponse(response);
}

export async function submitRun(track, name, inputs, signal, { car, color } = {}) {
  if (await requirePublication(name) !== driver) throw Error('Fahrerprofil gewechselt.');
  return request('', { publication: PUBLICATION_VERSION, track, name, inputs, ruleset: RULESET, car, color }, signal);
}
