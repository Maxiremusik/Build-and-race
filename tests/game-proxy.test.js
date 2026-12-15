import test from 'node:test';
import assert from 'node:assert/strict';
import proxy from '../deploy/cloudflare/game-proxy.js';

const site = 'https://playbuildandrace.com';
const server = 'https://race.maxiremusik.dev';

test('the bridge preserves paths, query strings, body and response stream', async t => {
  const response = new Response('ok');
  const upstream = t.mock.method(globalThis, 'fetch', async (req, options) => {
    assert.equal(req.url, server + '/api/community/test?room=A%2BB&v=2');
    assert.equal(req.headers.get('x-build-and-race-proxy'), 'playbuildandrace.com');
    assert.equal(req.headers.get('origin'), server);
    assert.equal(req.headers.get('host'), null);
    assert.equal(req.method, 'POST');
    assert.equal(await req.text(), 'test');
    assert.equal(options.redirect, 'manual');
    return response;
  });
  const req = new Request(site + '/api/community/test?room=A%2BB&v=2', {
    method: 'POST',
    headers: { Origin: site, Host: 'playbuildandrace.com' },
    body: 'test',
  });
  assert.equal(await proxy.fetch(req), response);
  assert.equal(upstream.mock.callCount(), 1);
});

test('only same-site browser WebSocket upgrades pass through', async t => {
  const upgrade = { status: 101 };
  const upstream = t.mock.method(globalThis, 'fetch', async req => {
    assert.equal(req.url, server + '/ws');
    assert.equal(req.headers.get('origin'), server);
    assert.equal(req.headers.get('upgrade'), 'websocket');
    return upgrade;
  });
  const socket = origin => new Request(site + '/ws', {
    headers: { Origin: origin, Upgrade: 'websocket' },
  });
  assert.equal(await proxy.fetch(socket(site)), upgrade);
  for (const origin of ['https://example.org', server, 'null']) {
    assert.equal((await proxy.fetch(socket(origin))).status, 403);
  }
  assert.equal(upstream.mock.callCount(), 1);
});

test('the proxy rejects other hosts and stops a redirect back to the same URL', async t => {
  const url = site + '/?room=TEST';
  const upstream = t.mock.method(globalThis, 'fetch', async () => Response.redirect(url, 301));
  assert.equal((await proxy.fetch(new Request(server))).status, 404);
  assert.equal((await proxy.fetch(new Request(url))).status, 502);
  assert.equal(upstream.mock.callCount(), 1);
});
