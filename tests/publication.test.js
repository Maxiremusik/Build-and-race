import test from 'node:test';
import assert from 'node:assert/strict';
import { driver, selectDriver } from '../client/driver.js';
import { autoShare, setAutoShare, canPublish, setPublication, publicationChoice, runIdentity } from '../client/publication.js';
import { guestKey, guestRequest, rememberGuest } from '../client/guest-api.js';
import { fetchBoard, submitRun } from '../client/leaderboard.js';
import { layoutId } from '../server/ranked-layout.js';
import { dragTrack } from './support/drag-track.js';

test('automatic sharing is separate, scoped to solo finishes and revocable during reservation', async t => {
  const data = new Map();
  globalThis.localStorage = {
    getItem: k => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), removeItem: k => data.delete(k),
  };
  globalThis.location = new URL('https://game.example/');
  t.after(() => { selectDriver(null); delete globalThis.localStorage; delete globalThis.location; });
  selectDriver(null);
  const marker = runIdentity();
  const submit = () => submitRun(dragTrack(), 'Alpha', [], undefined, { marker, automatic: true });
  setPublication(true);
  await assert.rejects(submit(), /Keine Veröffentlichung/);
  setPublication(false);
  setAutoShare(true);
  assert(!canPublish());
  await assert.rejects(guestRequest('community/tracks', { publication: 1 }, undefined, true, true), /Keine Veröffentlichung/);
  const paths = [];
  t.mock.method(globalThis, 'fetch', async url => {
    paths.push(url.pathname);
    setAutoShare(false);
    return Response.json({ guestKey: 'reserved' });
  });
  await assert.rejects(submit(), /Keine Veröffentlichung/);
  assert.deepEqual(paths, ['/api/community/guest']);
  setAutoShare(true);
  setPublication(false);
  assert(!autoShare());
});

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
    requests.push({ path: url.pathname, headers: options.headers, body: options.body ? JSON.parse(options.body) : Object.fromEntries(url.searchParams) });
    return Response.json({ entries: [] });
  });
  selectDriver(null);
  const marker = runIdentity();
  const send = () => submitRun(track, 'Alpha', [], undefined, { marker });
  assert.equal(publicationChoice(), null);
  await assert.rejects(send(), /Keine Veröffentlichung/);
  setPublication(false);
  selectDriver(null);
  assert.equal(publicationChoice(), false);
  assert.equal(runIdentity(), marker);
  await assert.rejects(send(), /Keine Veröffentlichung/);
  assert.equal(requests.length, 0);
  setPublication(true);
  const queue = Promise.withResolvers();
  driver.pendingWrite = queue.promise;
  const blocked = send();
  setPublication(false);
  setPublication(true);
  queue.resolve();
  await assert.rejects(blocked, /Keine Veröffentlichung/);
  assert.equal(requests.length, 0);
  rememberGuest('known');
  await send();
  assert.equal(requests.length, 1);
  assert.equal(requests[0].body.publication, 1);
  assert.ok(!JSON.stringify(requests).includes(marker));
  setPublication(false);
  await fetchBoard(track);
  assert.deepEqual(requests[1].body, { layout: layoutId(track) });
  const noWebCrypto = t.mock.getter(crypto, 'subtle', () => undefined);
  await fetchBoard(track);
  noWebCrypto.mock.restore();
  assert.deepEqual(requests[2].body, requests[1].body);
  const first = { id: 'synthetic-a' };
  selectDriver(first);
  const a = runIdentity();
  assert.equal(canPublish(), false);
  setPublication(true);
  rememberGuest('test-session');
  const queued = guestRequest('community/tracks', { track, publication: 1 }, undefined, true);
  selectDriver({ id: 'synthetic-b' });
  await assert.rejects(queued, /Fahrerprofil/);
  assert.equal(canPublish(), false);
  setPublication(true);
  assert.throws(send, /Fahrerprofil/);
  selectDriver(first);
  assert.equal(canPublish(), true);
  assert.notEqual(runIdentity(), a);
  assert.throws(() => submitRun(track, 'Alpha', [], undefined, { marker: a }), /Fahrerprofil/);
  assert.throws(() => submitRun(track, 'Alpha', []), /Fahrerprofil/);
  selectDriver(null);
  assert.equal(canPublish(), false);
  assert.equal(requests.length, 3);
});

test('blocked storage supports a session-only decision and defaults to private on reload', () => {
  selectDriver(null);
  setPublication(true);
  const marker = runIdentity();
  assert.ok(canPublish());
  assert.equal(runIdentity(), marker);
  selectDriver(null);
  assert.equal(canPublish(), false);
  assert.notEqual(runIdentity(), marker);
});

test('a frame ignoring storage writes keeps one guest and recording owner for approved runs', async t => {
  globalThis.localStorage = { getItem: () => null, setItem() {}, removeItem() {} };
  globalThis.location = new URL('https://game.example/');
  t.after(() => { selectDriver(null); delete globalThis.localStorage; delete globalThis.location; });
  selectDriver(null);
  const marker = runIdentity();
  const upload = () => submitRun(dragTrack(), 'Pilot', [], undefined, { marker });
  const calls = [];
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    calls.push([url.pathname, options.headers.Authorization]);
    return Response.json({ guestKey: 'assigned', entries: [] });
  });
  await assert.rejects(upload(), /Keine Veröffentlichung/);
  setPublication(true);
  await upload();
  await upload();
  assert.deepEqual(calls, [
    ['/api/community/guest', undefined],
    ['/api/leaderboard', 'Bearer assigned'],
    ['/api/leaderboard', 'Bearer assigned'],
  ]);
  setPublication(false);
  await assert.rejects(upload(), /Keine Veröffentlichung/);
  selectDriver(null);
  assert.equal(guestKey(), null);
  assert.notEqual(runIdentity(), marker);
  assert.equal(publicationChoice(), null);
});

test('a retired guest key cancels the upload and cannot silently reassign its recording', async t => {
  globalThis.location = new URL('https://game.example/');
  t.after(() => { selectDriver(null); delete globalThis.location; });
  selectDriver({ id: 'synthetic-session' });
  setPublication(true);
  rememberGuest('retired');
  const marker = runIdentity();
  const send = () => submitRun(dragTrack(), 'Alpha', [], undefined, { marker });
  const api = t.mock.method(globalThis, 'fetch', async () =>
    Response.json({ error: 'Fahrerprofil gewechselt.' }, { status: 401 }));
  await assert.rejects(send(), /Fahrerprofil/);
  assert.equal(guestKey(), null);
  assert.equal(publicationChoice(), false);
  setPublication(true);
  assert.throws(send, /Fahrerprofil/);
  assert.equal(api.mock.callCount(), 1);
});
