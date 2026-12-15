import test from 'node:test';
import assert from 'node:assert/strict';
import { driver, selectDriver } from '../client/driver.js';
import { canPublish, choosePublication, publicationChoice, recordingOwner } from '../client/publication.js';
import { guestKey, guestRequest, rememberGuest } from '../client/guest-api.js';
import { fetchBoard, submitRun } from '../client/leaderboard.js';
import { layoutId } from '../server/ranked-layout.js';
import { dragTrack } from './support/drag-track.js';

test('profile approval and the recording owner are checked again on retry and after queued writes', async t => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
  };
  globalThis.location = new URL('https://game.example/');
  t.after(() => { selectDriver(null); delete globalThis.localStorage; delete globalThis.location; });
  const track = dragTrack();
  const requests = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    requests.push({ path: url.pathname, headers: options.headers, body: JSON.parse(options.body) });
    return Response.json({ entries: [] });
  });
  selectDriver(null);
  const marker = recordingOwner();
  const send = () => submitRun(track, 'Alpha', [], undefined, { marker });
  assert.equal(publicationChoice(), null);
  await assert.rejects(send(), /Freigabe/);
  choosePublication(false);
  selectDriver(null);
  assert.equal(publicationChoice(), 'deny');
  assert.equal(recordingOwner(), marker);
  await assert.rejects(send(), /Freigabe/);
  assert.equal(requests.length, 0);
  choosePublication(true);
  const queue = Promise.withResolvers();
  driver.pendingWrite = queue.promise;
  const blocked = send();
  choosePublication(false);
  choosePublication(true);
  queue.resolve();
  await assert.rejects(blocked, /Freigabe/);
  assert.equal(requests.length, 0);
  await send();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.publication, 1);
  assert.ok(!JSON.stringify(requests).includes(marker));
  choosePublication(false);
  await fetchBoard(track);
  assert.deepEqual(requests[1].body, { layout: layoutId(track), mode: 'standard' });
  const noWebCrypto = t.mock.getter(crypto, 'subtle', () => undefined);
  await fetchBoard(track);
  noWebCrypto.mock.restore();
  assert.deepEqual(requests[2].body, requests[1].body);
  const first = { id: 'synthetic-a' };
  selectDriver(first);
  const a = recordingOwner();
  assert.equal(canPublish(), false);
  choosePublication(true);
  rememberGuest('test-session');
  const queued = guestRequest('community/tracks', { track, publication: 1 }, undefined, true);
  selectDriver({ id: 'synthetic-b' });
  await assert.rejects(queued, /Fahrerprofil/);
  assert.equal(canPublish(), false);
  choosePublication(true);
  assert.throws(send, /Fahrerprofil/);
  selectDriver(first);
  assert.equal(canPublish(), true);
  assert.notEqual(recordingOwner(), a);
  assert.throws(() => submitRun(track, 'Alpha', [], undefined, { marker: a }), /Fahrerprofil/);
  assert.throws(() => submitRun(track, 'Alpha', []), /Fahrerprofil/);
  selectDriver(null);
  assert.equal(canPublish(), false);
  assert.equal(requests.length, 3);
});

test('blocked storage supports a session-only decision and defaults to private on reload', () => {
  selectDriver(null);
  choosePublication(true);
  const marker = recordingOwner();
  assert.ok(canPublish());
  assert.equal(recordingOwner(), marker);
  selectDriver(null);
  assert.equal(canPublish(), false);
  assert.notEqual(recordingOwner(), marker);
});

test('a retired guest key cancels the upload and cannot silently reassign its recording', async t => {
  globalThis.location = new URL('https://game.example/');
  t.after(() => { selectDriver(null); delete globalThis.location; });
  selectDriver({ id: 'synthetic-session' });
  choosePublication(true);
  rememberGuest('retired');
  const marker = recordingOwner();
  const send = () => submitRun(dragTrack(), 'Alpha', [], undefined, { marker });
  const api = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'Fahrerprofil gewechselt.' }, { status: 401 }));
  await assert.rejects(send(), /Fahrerprofil/);
  assert.equal(guestKey(), null);
  assert.equal(publicationChoice(), 'deny');
  choosePublication(true);
  assert.throws(send, /Fahrerprofil/);
  assert.equal(api.mock.callCount(), 1);
});
