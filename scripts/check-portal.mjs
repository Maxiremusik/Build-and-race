// Read-only acceptance on the final public origin, including any CDN rules.
import assert from 'node:assert/strict';
import { portalPolicy, webPolicy } from '../build/server/http.js';
import { publicationProblems } from './check-publication.mjs';

assert.ok(process.argv.length === 3 || (process.argv.length === 4 && process.argv[3] === '--release'),
  'Aufruf: node scripts/check-portal.mjs https://DOMAIN [--release]');
const site = new URL(process.argv[2]);
assert.ok(site.protocol === 'https:' && site.href === site.origin + '/',
  'Die endgültige HTTPS-Adresse ohne Pfad oder Parameter angeben.');
const policy = portalPolicy(process.env.CRAZYGAMES_FRAME_ANCESTORS);
const request = (path, method = 'GET') => fetch(new URL(path, site), {
  method, redirect: 'error', signal: AbortSignal.timeout(10000),
});

if (process.argv[3] === '--release') {
  const problems = await publicationProblems(request);
  if (policy !== portalPolicy('crazygames'))
    problems.push('Den offiziellen Frame-Satz für Web und Apps mit CRAZYGAMES_FRAME_ANCESTORS=crazygames prüfen.');
  if (problems.length) {
    for (const problem of problems) console.error(problem);
    process.exitCode = 1;
  } else console.log('Impressum, Datenschutz DE/EN und Lizenzhinweise technisch geprüft. Inhaltliche Freigabe separat bestätigen.');
}

for (const path of ['/', '/crazygames', '/crazygames/', '/crazygames?room=TEST']) {
  for (const method of ['GET', 'HEAD']) {
    const response = await request(path, method);
    const { status, headers } = response;
    assert.equal(status, 200, method + ' ' + path);
    const html = await response.text();
    if (method === 'GET') {
      assert.match(html, /id="app"/);
      if (process.argv[3] === '--release' && path !== '/' &&
          /<a\b[^>]*\bhref=["']https:\/\/maxiremusik\.dev\/?["']/i.test(html)) {
        console.error('Zusätzlicher externer Link in der ausgelieferten Portalroute', path);
        process.exitCode = 1;
      }
    } else assert.equal(html, '');
    assert.match(headers.get('content-type'), /^text\/html\b/);
    assert.match(headers.get('cache-control'), /\bno-cache\b/);
    // Multiple CSP fields are enforced together. Check the full final policy.
    assert.equal(headers.get('content-security-policy'), path === '/' ? webPolicy : policy);
    assert.equal(headers.get('x-frame-options'), path === '/' ? 'SAMEORIGIN' : null);
  }
}
const health = await request('/health');
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { ok: true });
assert.equal((await request('/metrics', 'HEAD')).status, 404);
console.log(site.origin, 'GET und HEAD, Frame-Schutz, Cache, Healthcheck und interne Metriken geprüft.');
console.log(policy.split(';')[0]);
