import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { serve } from '../server/http.js';
import { imprintSections } from '../server/impressum.js';

const sample = JSON.parse(readFileSync(new URL('support/impressum.json', import.meta.url)));

test('public imprint and in-game text use the same configured fields', async (t) => {
  const data = { ...sample, additional: '<script>alert("Test")</script> & Test' };
  const server = createServer(serve('dist', null, null, null, null, null, JSON.stringify(data)));
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => server.close());
  const origin = 'http://127.0.0.1:' + server.address().port;
  for (const path of ['/impressum', '/impressum/?test=1', '/api/impressum', '/impressum.json']) {
    const url = origin + path;
    const api = path.startsWith('/api/') || path === '/impressum.json';
    const response = await fetch(url, { redirect: 'error' });
    assert.equal(response.status, 200);
    assert.equal(response.headers.get('x-robots-tag'), 'noindex');
    assert.equal(response.headers.get('cache-control'), api ? 'no-store' : 'no-store, no-transform');
    assert.equal(response.headers.get('content-type'),
      (api ? 'application/json' : 'text/html') + '; charset=utf-8');
    const body = await response.text();
    if (api) {
      const sections = JSON.parse(body);
      assert.deepEqual(sections.map(([, value]) => value), Object.values(data));
      assert.deepEqual(sections[2], ['Kontakt', sample.contact]);
    } else {
      assert.match(response.headers.get('content-security-policy'), /^frame-ancestors 'self'; default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self'$/);
      assert.equal(response.headers.get('x-frame-options'), 'SAMEORIGIN');
      assert.match(body, /<h1>Impressum<\/h1>/);
      assert.match(body, /Beispielstudio &amp; Testteam/);
      assert.ok(body.includes(sample.address));
      assert.ok(body.includes(sample.contact));
      assert.match(body, /&lt;script&gt;/);
      assert.doesNotMatch(body, /<script|<canvas|<iframe/i);
    }
    const head = await fetch(url, { method: 'HEAD' });
    assert.equal(head.status, 200);
    assert.equal(Number(head.headers.get('content-length')), Buffer.byteLength(body));
    assert.equal(await head.text(), '');
    assert.equal((await fetch(url, { method: 'POST' })).status, 405);
  }
  assert.equal((await fetch(origin + '/impressum/extra')).status, 404);
});

test('only explicit public fields are accepted, optional rows can be omitted', () => {
  const { provider, address, contact } = sample;
  const minimal = { provider, address, contact };
  assert.equal(imprintSections(JSON.stringify(minimal)).length, 3);
  for (const field of Object.keys(minimal)) {
    assert.throws(() => imprintSections(JSON.stringify({ ...minimal, [field]: '  ' })), /IMPRESSUM_JSON/);
  }
  for (const invalid of ['null', 'test', '[]', JSON.stringify({ ...minimal, privateNotes: 'Test' })])
    assert.throws(() => imprintSections(invalid), /IMPRESSUM_JSON/);
});

test('public contact distinguishes country from full address and supports a separate deployment', () => {
  const { provider, address, contact } = sample;
  const record = { provider, country: 'Musterland', contact };
  const partial = imprintSections('', '  ', record);
  assert.deepEqual(partial.slice(0, 3), [
    ['Anbieter', provider], ['Land', record.country], ['Kontakt', contact],
  ]);
  assert.match(partial[3][1], /Postanschrift fehlt/);
  assert.deepEqual(imprintSections('', address, record), [
    ['Anbieter', provider], ['Anschrift', address], ['Kontakt', contact],
  ]);
  const other = { provider: 'Testfirma', address: 'Testort', contact: 'test@firma.example' };
  assert.deepEqual(imprintSections(JSON.stringify(other), address, record), [
    ['Anbieter', other.provider], ['Anschrift', other.address], ['Kontakt', other.contact],
  ]);
});
