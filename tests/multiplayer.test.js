import test from 'node:test';
import assert from 'node:assert/strict';
import { backendMode, configureEntry } from '../server/game-entry.js';
import { cancelGameRequests } from '../client/backend.js';
import { inviteLink } from '../client/net.js';
import { startDriver } from '../client/driver.js';
import { runIdentity, setPublication } from '../client/publication.js';
import { guestKey, publicRequest } from '../client/guest-api.js';
import { submitRun } from '../client/leaderboard.js';
import { clientAddress, jsonEndpoint } from '../server/json-api.js';
import { dragTrack } from './support/drag-track.js';

function site(t) {
  globalThis.location = new URL('https://game.example/?ticket=secret&room=ABCD23#private');
  t.after(() => { delete globalThis.location; startDriver(); });
}

test('the runtime may restrict a static build but cannot override solo with online', () => {
  const html = '<html lang="de">';
  assert.equal(backendMode(), 'online');
  assert.equal(configureEntry(html, 'online'), html);
  const solo = configureEntry(html, 'solo');
  assert.equal(solo, '<html data-backend="solo" lang="de">');
  assert.equal(configureEntry(solo, 'solo'), solo);
  assert.equal(configureEntry(solo, 'online'), solo);
  assert.throws(() => configureEntry(html, 'unknown'), /GAME_BACKEND/);
});

test('invitation links only contain the site origin and a valid room code', t => {
  site(t);
  assert.equal(inviteLink('ABCD23'), 'https://game.example/?room=ABCD23');
  for (const invalid of ['ABCD233', 'ABCD23&ticket=x', 'ABCD#3', '']) {
    assert.throws(() => inviteLink(invalid), /Raumcode/);
  }
});

test('revoking a first upload during guest reservation blocks the inputs and a late credential', async t => {
  site(t);
  startDriver();
  setPublication(true);
  const started = Promise.withResolvers(), delayed = Promise.withResolvers();
  const api = t.mock.method(globalThis, 'fetch', async (url, options) => {
    started.resolve({ url, options });
    return delayed.promise;
  });
  const upload = submitRun(dragTrack(), 'Ava', [], undefined, { marker: runIdentity() });
  const { url, options } = await started.promise;
  assert.equal(url.pathname, '/api/community/guest');
  assert.deepEqual(JSON.parse(options.body), { publication: 1 });
  setPublication(false);
  setPublication(true);
  assert.equal(options.signal.aborted, true);
  delayed.resolve(Response.json({ guestKey: 'stale' }));
  await assert.rejects(upload, /Keine Veröffentlichung/);
  assert.equal(api.mock.callCount(), 1);
  assert.equal(guestKey(), null);
});

test('a transport ignoring scene cancellation cannot deliver a stale room list', async t => {
  site(t);
  const delayed = Promise.withResolvers();
  t.mock.method(globalThis, 'fetch', () => delayed.promise);
  const list = publicRequest('community/rooms');
  cancelGameRequests();
  delayed.resolve(Response.json({ rooms: [{ code: 'ABC234' }] }));
  await assert.rejects(list, { name: 'AbortError' });
});

test('only a configured single-hop proxy can supply the client IP', () => {
  const req = { headers: { 'x-forwarded-for': '192.0.2.12' }, socket: { remoteAddress: '::ffff:127.0.0.1' } };
  assert.equal(clientAddress(req, ''), '127.0.0.1');
  assert.equal(clientAddress(req, '127.0.0.2'), '127.0.0.1');
  assert.equal(clientAddress(req, '127.0.0.1'), '192.0.2.12');
  for (const invalid of ['192.0.2.12, 192.0.2.13', 'broken', undefined]) {
    req.headers['x-forwarded-for'] = invalid;
    assert.equal(clientAddress(req, '127.0.0.1'), '127.0.0.1');
  }
});

test('unverified guest keys share the anonymous limit while real owners get separate budgets', async () => {
  const keys = ['a'.repeat(48), 'b'.repeat(48)];
  const handle = jsonEndpoint('test', () => true, () => ({}), key => keys.includes(key) ? key : null);
  async function status(key) {
    let code;
    await handle({ complete: true, headers: { authorization: 'Bearer ' + key }, socket: { remoteAddress: '127.0.0.1' } },
      { writeHead(value) { code = value; }, end() {} });
    return code;
  }
  for (let i = 0; i < 48; ++i) {
    assert.equal(await status(i.toString(16).padStart(48, '0')), 200);
    assert.equal(await status(keys[0]), 200);
  }
  assert.equal(await status('c'.repeat(48)), 429);
  assert.equal(await status(keys[0]), 429);
  assert.equal(await status(keys[1]), 200);
});
