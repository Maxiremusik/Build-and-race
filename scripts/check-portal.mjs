// Read-only acceptance on the final public origin, including any CDN rules.
import assert from 'node:assert/strict';
import { portalPolicy } from '../build/server/http.js';

assert.ok(process.argv[2], 'Aufruf: node scripts/check-portal.mjs https://DOMAIN');
const site = new URL(process.argv[2]);
assert.ok(site.protocol === 'https:' && site.href === site.origin + '/',
  'Die endgültige HTTPS-Adresse ohne Pfad oder Parameter angeben.');
const policy = portalPolicy(process.env.CRAZYGAMES_FRAME_ANCESTORS);
const request = (path, method = 'GET') => fetch(new URL(path, site), {
  method, redirect: 'error', signal: AbortSignal.timeout(10000),
});

for (const path of ['/', '/crazygames', '/crazygames/', '/crazygames?room=TEST']) {
  for (const method of ['GET', 'HEAD']) {
    const response = await request(path, method);
    const { status, headers } = response;
    assert.equal(status, 200, method + ' ' + path);
    if (method === 'GET') assert.match(await response.text(), /id="app"/);
    else assert.equal(await response.text(), '');
    assert.match(headers.get('content-type'), /^text\/html\b/);
    assert.match(headers.get('cache-control'), /\bno-cache\b/);
    // Multiple CSP fields are enforced together. Check the full final policy.
    assert.equal(headers.get('content-security-policy'), path === '/' ? "frame-ancestors 'self'" : policy);
    assert.equal(headers.get('x-frame-options'), path === '/' ? 'SAMEORIGIN' : null);
  }
}
const health = await request('/health');
assert.equal(health.status, 200);
assert.deepEqual(await health.json(), { ok: true });
assert.equal((await request('/metrics', 'HEAD')).status, 404);
console.log(site.origin, 'GET und HEAD, Frame-Schutz, Cache, Healthcheck und interne Metriken geprüft.');
console.log(policy.split(';')[0]);
