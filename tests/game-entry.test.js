import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdtemp, readdir, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { WebSocket } from 'ws';
import { createRaceServer } from '../server/index.js';
import { localMetrics, portalPolicy, publicSite, webPolicy } from '../server/http.js';
import { getPlatformProfile } from '../shared/platform.js';
import { client } from './support/ws-driver.js';

async function start(t, frameAncestors = '') {
  const dataDir = await mkdtemp(join(tmpdir(), 'br-entry-'));
  const app = createRaceServer({ dataDir, frameAncestors, domain: 'Rennen.example.org' });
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
  assert.match(html, /<script type="module"[^>]*src="\.\/assets\/[^"]+\.js"/);
  assert.doesNotMatch(html, /(?:href|src)="\/(?:assets|fonts)\//);
  const privateHtml = await (await fetch(origin + '/crazygames')).text();
  assert.doesNotMatch(privateHtml, /<iframe|(?:src|href)="(?:https?:)?\/\//i);
  assert.doesNotMatch(privateHtml, /canonical|application\/ld\+json|TEST/);
  assert.equal(html.slice(html.indexOf('<body>')), privateHtml.slice(privateHtml.indexOf('<body>')));

  for (const [path, profile] of [
    ['/', 'web'],
    ['/?platform=crazygames', 'web'],
    ['/?room=TEST', 'web'],
    ['/?invite=TEST', 'web'],
    ['/index.html', 'web'],
    ['/%69ndex.html', 'web'],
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
      assert.equal(response.headers.get('cache-control'), 'no-cache');
      assert.equal(response.headers.get('content-security-policy').split(';')[0], "frame-ancestors 'self'");
      assert.match(response.headers.get('content-type'), /^text\/html/);
      const expected = path === '/' ? html : privateHtml;
      assert.equal(response.headers.get('x-robots-tag'), path === '/' ? null : 'noindex', path);
      assert.equal(Number(response.headers.get('content-length')), Buffer.byteLength(expected));
      assert.equal(await response.text(), method === 'HEAD' ? '' : expected);
    }
  }
  assert.equal((await fetch(origin + '/crazygames', { method: 'POST' })).status, 405);
  assert.equal((await fetch(origin + '/crazygames/missing')).status, 404);
});

test('lander returns to the local game and keeps invitations without following external targets', async t => {
  const origin = await start(t);
  const query = '?room=TEST42&next=https://other.example/';
  for (const path of ['/lander', '/lander/']) {
    for (const method of ['GET', 'HEAD']) {
      const response = await fetch(origin + path + query, { method, redirect: 'manual' });
      assert.equal(response.status, 302);
      assert.equal(response.headers.get('location'), '/' + query);
      assert.equal(response.headers.get('cache-control'), 'no-store');
    }
  }
  const game = await fetch(origin + '/lander');
  assert.equal(game.url, origin + '/');
  assert.match(await game.text(), /id="app"/);
  assert.equal((await fetch(origin + '/lander/unknown')).status, 404);
  assert.equal((await fetch(origin + '/lander', { method: 'POST' })).status, 405);
});

test('only portal documents allow the configured parents, inline retry handler and SDK script', async (t) => {
  const origin = await start(t, 'https://preview.example:8443, https://play.example');
  for (const path of ['/', '/index.html', '/?platform=crazygames', '/crazygames', '/crazygames/?room=TEST']) {
    for (const method of ['GET', 'HEAD']) {
      const res = await fetch(origin + path, { method });
      const csp = res.headers.get('content-security-policy');
      if (!path.startsWith('/crazygames')) {
        assert.equal(csp, webPolicy);
        assert.match(csp, /default-src 'none'/);
        assert.doesNotMatch(csp, /crazygames|unsafe-eval|script-src[^;]*unsafe-inline/);
        assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
        continue;
      }
      assert.equal(res.headers.get('x-frame-options'), null);
      assert.equal(csp.split(';')[0], "frame-ancestors 'self' https://preview.example:8443 https://play.example");
      assert.ok(csp.split('; ').includes("connect-src 'self'"));
      if (method === 'GET') {
        const html = await res.text();
        const script = html.match(/<script>([\s\S]*?)<\/script>/)[1];
        const hash = createHash('sha256').update(script).digest('base64');
        assert.ok(csp.split('; ').includes(
          `script-src 'self' 'sha256-${hash}' https://sdk.crazygames.com/crazygames-sdk-v3.js`));
        const chunk = html.match(/src="(\.\/assets\/[^"]+\.js)"/)[1];
        const base = new URL(html.match(/<base href="([^"]+)"/)[1], res.url);
        const asset = await fetch(new URL(chunk, base), { method: 'HEAD' });
        assert.match(asset.headers.get('cache-control'), /immutable/);
      }
    }
  }
  const logo = await fetch(origin + '/assets/mark.svg');
  assert.equal(logo.headers.get('cache-control'), 'no-cache');
});

test('an explicit preset covers the HTTPS and iOS ancestor chain only on the portal', async t => {
  const origin = await start(t, 'crazygames,crazygames');
  for (const path of ['/crazygames', '/crazygames/?lang=de']) {
    const res = await fetch(origin + path);
    assert.equal(res.headers.get('content-security-policy').split(';')[0],
      "frame-ancestors 'self' *.crazygames.com capacitor://*.crazygames.com");
    assert.equal(res.headers.get('x-frame-options'), null);
  }
  for (const path of ['/', '/index.html', '/?platform=crazygames']) {
    const res = await fetch(origin + path);
    assert.equal(res.headers.get('content-security-policy'), webPolicy);
    assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  }
});

test('reject wildcards, credentials, insecure origins and CSP injection at startup', () => {
  for (const input of ['*', 'https://*.example', 'https://a.example/path', 'http://a.example',
    'https://user@a.example', 'https://a.example:65536', 'https://a.example;script-src *',
    'crazygames.com', 'crazygames.evil', 'capacitor://app.example', 'https://a..example',
    'https://a.example,https://b.example\r\nX-Header: value']) {
    assert.throws(() => portalPolicy(input), /CRAZYGAMES_FRAME_ANCESTORS/);
  }
});

test('metrics require a direct loopback connection, health remains available through a proxy', async t => {
  const origin = await start(t);
  assert.equal((await fetch(origin + '/metrics')).status, 200);
  for (const remoteAddress of ['192.0.2.1', '::ffff:192.0.2.1', '2001:db8::1', undefined])
    assert.equal(localMetrics({ socket: { remoteAddress }, headers: {} }), false);
  for (const header of ['X-Forwarded-For', 'Forwarded', 'X-Real-IP', 'X-Forwarded-Proto']) {
    const headers = { [header]: '127.0.0.1' };
    assert.equal((await fetch(origin + '/metrics', { headers })).status, 404);
    assert.equal((await fetch(origin + '/health', { headers })).status, 200);
  }
});

test('shipped notices include the client licenses and both Fontsource families', async t => {
  const origin = await start(t);
  const response = await fetch(origin + '/licenses.txt');
  assert.equal(response.status, 200);
  assert.match(response.headers.get('content-type'), /^text\/plain/);
  const notices = await response.text();
  for (const file of ['LICENSE', ...['three', '@noble/hashes', '@fontsource/barlow',
    '@fontsource/barlow-condensed'].map(p => 'node_modules/' + p + '/LICENSE')])
    assert.ok(notices.includes((await readFile(file, 'utf8')).trim()), file);
  assert.match(notices, /Vite contributors/);
  assert.match(await (await fetch(origin + '/impressum')).text(), /href="\/licenses.txt"/);
});

test('a permitted ancestor gains no HTTP or WebSocket access to the backend', async (t) => {
  const parent = 'https://play.example';
  const origin = await start(t, parent);
  const preflight = await fetch(origin + '/api/community/tracks', {
    method: 'OPTIONS',
    headers: { Origin: parent, 'Access-Control-Request-Method': 'POST',
      'Access-Control-Request-Headers': 'authorization,content-type' },
  });
  assert.equal(preflight.status, 405);
  assert.equal(preflight.headers.get('access-control-allow-origin'), null);
  const ws = origin.replace('http:', 'ws:') + '/ws';
  for (const other of [parent, 'null', origin.replace('http:', 'https:')]) {
    const socket = new WebSocket(ws, { origin: other });
    await assert.rejects(once(socket, 'open'), /socket hang up|ECONNRESET/);
  }
  const socket = new WebSocket(ws, { origin });
  await once(socket, 'open');
  socket.close();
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

test('only the configured HTTPS home is advertised and indexable', async (t) => {
  const origin = await start(t);
  const home = 'https://rennen.example.org/';
  const response = await fetch(origin, { headers: { 'X-Forwarded-Host': 'other.example' } });
  const html = await response.text();
  assert.match(html, /<html lang="de">/);
  assert.match(html, /<title>Build &amp; Race [^<]*3D-Rennspiel[^<]*Streckeneditor/);
  assert.match(html, /<meta name="description" content="[^"]*Zeitfahren[^"]*Browser/);
  assert.equal(html.match(/<h1\b/g)?.length, 1);
  assert.match(html, /<h1>.*href="\/".*Build .*&amp;.* Race.*<\/h1>/);
  assert.match(html, /class="game-intro">[^<]*solo[^<]*Multiplayer[^<]*Zeitfahren[^<]*Streckeneditor/);
  assert.deepEqual(html.match(/<link rel="canonical"[^>]*>/g), [`<link rel="canonical" href="${home}" />`]);
  assert.doesNotMatch(html, /noindex|hreflang|other\.example/i);
  const game = JSON.parse(html.match(/<script type="application\/ld\+json">(.*?)<\/script>/)[1]);
  assert.deepEqual(game, {
    '@context': 'https://schema.org', '@type': 'VideoGame', name: 'Build & Race',
    url: home, inLanguage: 'de', genre: 'Rennspiel', gamePlatform: 'Webbrowser',
    playMode: ['https://schema.org/SinglePlayer', 'https://schema.org/MultiPlayer'],
  });

  for (const [path, type] of [['/robots.txt', 'text/plain'], ['/sitemap.xml', 'application/xml']]) {
    const result = await fetch(origin + path);
    assert.equal(result.status, 200);
    assert.equal(result.headers.get('content-type'), type + '; charset=utf-8');
    const text = await result.text();
    if (path === '/robots.txt')
      assert.equal(text, `User-agent: *\nAllow: /\nSitemap: ${home}sitemap.xml\n`);
    else {
      assert.match(text, /<urlset xmlns="http:\/\/www.sitemaps.org\/schemas\/sitemap\/0.9">/);
      assert.deepEqual(text.match(/<loc>.*?<\/loc>/g), [`<loc>${home}</loc>`]);
    }
    const head = await fetch(origin + path, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(Number(head.headers.get('content-length')), Buffer.byteLength(text));
    assert.equal(await head.text(), '');
  }
  for (const path of ['/metrics', '/health', '/api/community/rooms'])
    assert.equal((await fetch(origin + path)).headers.get('x-robots-tag'), 'noindex');
  for (const method of ['GET', 'HEAD'])
    assert.equal((await fetch(origin + '/unbekannt', { method })).status, 404);
});

test('public domain configuration rejects URLs and markup', () => {
  for (const domain of ['http://example.org', 'a/b', 'a@b', 'a?room=TEST', 'a:443', 'a"><script>'])
    assert.throws(() => publicSite(domain), /DOMAIN/);
});

test('the embedded player can load local intro media and probe video ranges', async t => {
  const url = await start(t);
  const entry = await fetch(url + '/crazygames');
  assert.ok(entry.headers.get('content-security-policy').split('; ').includes("media-src 'self'"));
  const name = (await readdir('dist/assets')).find(file => file.endsWith('.mp4'));
  const video = url + '/assets/' + name;
  const range = await fetch(video, { headers: { Range: 'bytes=0-1' } });
  assert.equal(range.status, 206);
  assert.equal(range.headers.get('Content-Type'), 'video/mp4');
  assert.match(range.headers.get('Content-Range'), /^bytes 0-1\/\d+$/);
  assert.equal((await range.arrayBuffer()).byteLength, 2);
  const outside = await fetch(video, { headers: { Range: 'bytes=999999999-' } });
  assert.equal(outside.status, 416);
});
