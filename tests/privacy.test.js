import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { serve } from '../server/http.js';
import { imprintSections } from '../server/impressum.js';
import { privacyNotices } from '../server/privacy.js';

const sample = JSON.parse(readFileSync(new URL('support/impressum.json', import.meta.url)));
const fields = {
  bases: 'Test <script> & Text', recipients: 'Anbieter im Test', transfers: 'Testgebiet',
  retention: 'Testfrist', rights: 'Testanfrage', minors: 'Testregeln',
};
const approved = { approved: true, de: fields, en: { ...fields, bases: 'Test only' } };

async function start(t, raw = '') {
  const server = createServer(serve('dist', null, null, null, null, null, JSON.stringify(sample), raw));
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

test('standalone privacy notice and in-game text agree without login, scripts or a game session', async t => {
  const origin = await start(t);
  for (const [suffix, title] of [['', 'Datenschutz'], ['/?room=ignored', 'Datenschutz'], ['?lang=en', 'Privacy']]) {
    const path = origin + '/datenschutz' + suffix;
    const api = origin + '/api/datenschutz' + suffix.replace(/^\//, '');
    const page = await fetch(path, { redirect: 'error' });
    const data = await fetch(api, { redirect: 'error' });
    const solo = await fetch(origin + '/datenschutz.json' + suffix.replace(/^\//, ''), { redirect: 'error' });
    for (const response of [page, data, solo]) {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), 'no-store');
      assert.equal(response.headers.get('referrer-policy'), 'no-referrer');
      assert.equal(response.headers.get('x-robots-tag'), 'noindex');
      assert.equal(response.headers.get('set-cookie'), null);
      const head = await fetch(response.url, { method: 'HEAD' });
      assert.equal(head.status, 200);
      assert.equal(head.headers.get('content-length'), response.headers.get('content-length'));
      assert.equal(await head.text(), '');
      assert.equal((await fetch(response.url, { method: 'POST' })).status, 405);
    }
    assert.equal(page.headers.get('content-type'), 'text/html; charset=utf-8');
    assert.equal(page.headers.get('content-security-policy'), "frame-ancestors 'self'");
    assert.equal(data.headers.get('content-type'), 'application/json; charset=utf-8');
    const html = await page.text();
    const notice = await data.json();
    assert.deepEqual(await solo.json(), notice);
    assert.equal(notice.title, title);
    assert.match(notice.warning, /Entwurf|Draft/);
    assert.ok(html.includes('<h1>' + title + '</h1>'));
    assert.doesNotMatch(html, /<script|<canvas|<iframe|ignored|https?:\/\//i);
    assert.ok(html.includes(sample.contact));
    assert.ok(html.includes('Beispielstudio &amp; Testteam'));
    assert.match(html, /Löschung beantragen|Request deletion/);
    for (const text of [notice.intro, notice.warning, ...notice.sections.flat()])
      assert.ok(html.includes(text.replaceAll('&', '&amp;')));
  }
  assert.equal((await fetch(origin + '/datenschutz/extra')).status, 404);
});

test('only complete, approved public copy with a full imprint clears the draft notice', async t => {
  const imprint = imprintSections(JSON.stringify(sample));
  const partial = imprintSections('', '', { ...sample, country: 'Test' });
  const raw = JSON.stringify(approved);
  assert.ok(privacyNotices(partial, raw).de.warning);
  assert.ok(privacyNotices(imprint, JSON.stringify({ ...approved, approved: false })).en.warning);
  const origin = await start(t, raw);
  const html = await (await fetch(origin + '/datenschutz')).text();
  assert.match(html, /Test &lt;script&gt; &amp; Text/);
  assert.doesNotMatch(html, /<script|Entwurf ·|Test only/);
  const english = await (await fetch(origin + '/api/datenschutz?lang=en')).json();
  assert.ok(!english.warning);
  assert.ok(english.sections.flat().includes(approved.en.bases));
  assert.ok(!english.sections.flat().includes(fields.bases));
});

test('unknown, private and incomplete fields fail without logging the supplied values', () => {
  const imprint = imprintSections(JSON.stringify(sample));
  for (const raw of ['invalid', 'null', '[]', '{}', ...[
    { ...approved, approved: 'true' }, { ...approved, note: 'private' },
    { ...approved, en: { ...fields, minors: '  ' } }, { ...approved, de: { ...fields, note: 'private' } },
  ].map(value => JSON.stringify(value))])
    assert.throws(() => privacyNotices(imprint, raw), /^Error: DATENSCHUTZ_JSON (enthält ungültiges JSON|benötigt approved und vollständige öffentliche Texte für de und en)\.$/);
});
