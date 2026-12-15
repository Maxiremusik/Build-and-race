import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRaceServer } from '../server/index.js';
import { publicSite } from '../server/http.js';
import { getPlatformProfile } from '../shared/platform.js';
import { client } from './support/ws-driver.js';

async function start(t) {
  const dataDir = await mkdtemp(join(tmpdir(), 'br-entry-'));
  const app = createRaceServer({ dataDir, domain: 'Rennen.example.org' });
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
