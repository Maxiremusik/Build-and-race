import test from 'node:test';
import assert from 'node:assert/strict';
import { backendMode, configureEntry } from '../shared/platform.js';
import { createPlatform } from '../client/platform.js';
import { apiFetch, cancelGameRequests, disableBackend, roomUrl } from '../client/backend.js';
import { connectRoom } from '../client/net.js';
import { selectDriver } from '../client/driver.js';
import { runIdentity, setPublication } from '../client/publication.js';
import { guestKey, publicRequest } from '../client/guest-api.js';
import { submitRun } from '../client/leaderboard.js';
import { clientAddress, jsonEndpoint } from '../server/json-api.js';
import { dragTrack } from './support/drag-track.js';

function frame(t) {
  globalThis.location = new URL('https://game.example/crazygames?ticket=secret&room=ABCD23#private');
  t.after(() => { delete globalThis.location; selectDriver(null); });
}

test('the runtime may restrict a static build but cannot override solo with online', () => {
  const html = '<html lang="de">';
  assert.equal(backendMode(), 'online');
  assert.equal(configureEntry(html, 'online'), html);
  const web = configureEntry(html, 'web-only');
  const solo = configureEntry(html, 'solo');
  assert.equal(web, '<html data-backend="web-only" lang="de">');
  assert.equal(configureEntry(web, 'solo'), solo);
  assert.equal(configureEntry(solo, 'web-only'), solo);
  assert.equal(configureEntry(solo, 'online'), solo);
  assert.throws(() => configureEntry(html, 'unknown'), /GAME_BACKEND/);
});

test('a direct link is rebuilt from the origin, and only a usable SDK game link leaves the frame', async t => {
  frame(t);
  const code = 'ABCD23';
  assert.equal(createPlatform('web').inviteLink(code), 'https://game.example/?room=ABCD23');
  const listeners = new Set();
  let link;
  const game = {
    getInviteParam: key => key === 'room' && code,
    addJoinRoomListener: fn => listeners.add(fn),
    removeJoinRoomListener: fn => listeners.delete(fn),
    inviteLink: params => { assert.deepEqual(params, { room: code }); return link; },
    isInstantMultiplayer: true,
  };
  const platform = createPlatform('crazygames', { load: () => ({ game }) });
  await platform.init();
  assert.equal(platform.instantMultiplayer, true);
  assert.equal(platform.initialRoom(), code);
  const rooms = [];
  platform.onRoomInvite(room => rooms.push(room));
  const [join] = listeners;
  join({ room: code });
  join({ room: 4 });
  const base = 'https://www.crazygames.com/game/test';
  const params = '?czy_invite=true&utm_source=invite&czy_invite_params=room%3DABCD23';
  for (link of [undefined, location.href, base + params + '&ticket=private',
    base + params + '%26guestKey%3Dprivate', base + '?room=XYZ987',
    base + params + '#private', 'https://crazygames.com.invalid/game/test' + params,
    'https://www.crazygames.com/game/your-game-will-appear-here' + params]) {
    assert.equal(platform.inviteLink(code), null);
  }
  link = base + params + '&czy_invited_by=sdk';
  assert.equal(platform.inviteLink(code), link);
  assert.equal(platform.inviteLink('ABCD233'), null);
  platform.dispose();
  join({ room: 'XYZ987' });
  assert.equal(listeners.size, 0);
  assert.deepEqual(rooms, [code]);
});

test('revoking a first upload during guest reservation blocks the inputs and a late credential', async t => {
  frame(t);
  selectDriver({ id: 'guest-reservation' });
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
  frame(t);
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

test('SDK offline mode also blocks deferred API and room calls before any prompt or connection', async t => {
  frame(t);
  const platform = createPlatform('crazygames', { load: () => ({ game: { isOfflineMode: true } }) });
  await platform.init();
  assert.equal(platform.offline, true);
  const api = t.mock.method(globalThis, 'fetch', () => assert.fail('unexpected API call'));
  disableBackend();
  await assert.rejects(apiFetch('impressum'), /ausgeschaltet/);
  await assert.rejects(connectRoom(), /ausgeschaltet/);
  assert.throws(() => roomUrl(), /ausgeschaltet/);
  assert.equal(api.mock.callCount(), 0);
});
