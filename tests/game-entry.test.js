import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceServer } from '../server/index.js';
import { getPlatformProfile } from '../shared/platform.js';
import { client } from './support/ws-driver.js';

async function start(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'br-entry-'));
  const app = createRaceServer({ dataDir });
  t.after(async () => {
    await app.close();
    await rm(dataDir, { recursive: true, force: true });
  });
  const { port } = await app.listen(0, '127.0.0.1');
  return 'http://127.0.0.1:' + port;
}

test('both entry paths serve one game without redirects or an iframe', async (t) => {
  const origin = await start(t);
  const html = await (await fetch(origin)).text();
  assert.match(html, /id="app"/);
  assert.match(html, /<script type="module"[^>]*src="\/assets\/[^"]+\.js"/);
  assert.doesNotMatch(html, /<iframe|(?:src|href)="(?:https?:)?\/\//i);

  for (const [path, profile] of [
    ['/', 'web'],
    ['/?platform=crazygames', 'web'],
    ['/crazygames', 'crazygames'],
    ['/crazygames/', 'crazygames'],
    ['/crazygames?room=TEST', 'crazygames'],
    ['/crazygames/?room=TEST&platform=web', 'crazygames'],
  ]) {
    for (const method of ['GET', 'HEAD']) {
      const response = await fetch(origin + path, { method, redirect: 'error' });
      assert.equal(response.status, 200, method + ' ' + path);
      assert.equal(response.url, origin + path);
      assert.equal(getPlatformProfile(new URL(response.url).pathname), profile);
      assert.match(response.headers.get('content-type'), /^text\/html/);
      assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(html));
      assert.equal(await response.text(), method === 'HEAD' ? '' : html);
    }
  }
  assert.equal((await fetch(origin + '/crazygames', { method: 'POST' })).status, 405);
  assert.equal((await fetch(origin + '/crazygames/missing')).status, 404);
});

test('health, API and WebSocket requests stay at the site root', async (t) => {
  const origin = await start(t);
  assert.deepEqual(await (await fetch(origin + '/health')).json(), { ok: true });
  assert.deepEqual(await (await fetch(origin + '/api/community/rooms')).json(), { rooms: [] });
  for (const path of ['/api/', '/ws', '/crazygames/health', '/crazygames/api/community/rooms'])
    assert.equal((await fetch(origin + path)).status, 404, path);
  const guest = await client(origin.replace('http:', 'ws:') + '/ws');
  guest.close();
  assert.equal(guest.state.phase, 'lobby');
});
