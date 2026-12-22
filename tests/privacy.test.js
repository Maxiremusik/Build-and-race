import assert from 'node:assert/strict';
import { once } from 'node:events';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import test from 'node:test';
import { serve } from '../server/http.js';
import { imprintSections } from '../server/impressum.js';
import projectNotice from '../server/datenschutz.public.json' with { type: 'json' };
import { privacyNotices } from '../server/privacy.js';
import { publicationProblems, sameClient } from '../scripts/check-publication.mjs';

const sample = JSON.parse(readFileSync(new URL('support/impressum.json', import.meta.url)));
const fields = {
  bases: 'Test <script> & Text', recipients: 'Anbieter im Test', transfers: 'Testgebiet',
  retention: 'Testfrist', rights: 'Testanfrage', minors: 'Testregeln',
};
const approved = { approved: true, de: fields, en: { ...fields, bases: 'Test only' } };

async function start(t, raw = '', imprint = JSON.stringify(sample)) {
  const server = createServer(serve('dist', { imprintJson: imprint, privacyJson: raw }));
  t.after(() => server.close());
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  return 'http://127.0.0.1:' + server.address().port;
}

test('release checks require approved notices in both languages, consistent contacts and delivered licenses', async t => {
  const ready = await start(t, JSON.stringify(approved));
  const draft = await start(t);
  const missing = await start(t, JSON.stringify(approved), '');
  const unfinished = await start(t, JSON.stringify({
    approved: true,
    de: { ...fields, retention: 'Die tatsächliche Frist beim Hoster ist noch unbestätigt.' },
    en: { ...fields, retention: 'The hosting provider’s actual retention period is still unconfirmed.' },
  }));
  const check = (origin, overrides = {}) =>
    publicationProblems(path => overrides[path]?.() ?? fetch(origin + path));
  assert.deepEqual(await check(ready), []);
  const problems = await check(draft);
  assert.equal(problems.length, 2);
  assert.match(problems[0], /DE.*Entwurf/);
  assert.match(problems[1], /EN.*Entwurf/);
  assert.ok((await check(missing)).some(problem => problem.includes('Anschrift')));
  assert.equal((await check(unfinished)).filter(problem => problem.includes('Vorlage')).length, 2);
  const mismatches = await check(ready, {
    '/datenschutz?lang=en': () => fetch(ready + '/datenschutz'),
    '/api/impressum': () => new Response('private excerpt', { headers: { 'Content-Type': 'application/json' } }),
    '/licenses.txt': () => new Response(''),
  });
  assert.equal(mismatches.length, 3);
  assert.match(mismatches.join(), /Impressum.*EN.*Lizenz/);
  assert.ok(!mismatches.join().includes(sample.contact));
  assert.ok(!mismatches.join().includes('private excerpt'));
});

test('release checks compare project texts with the shipped server, preserving independent deployments', async t => {
  const project = { ...projectNotice, approved: true };
  const current = await start(t, JSON.stringify(project));
  const earlier = await start(t, JSON.stringify({
    ...project,
    en: { ...project.en, transfers: 'A previously approved paragraph.' },
  }));
  const licenses = readFileSync(new URL('../dist/licenses.txt', import.meta.url), 'utf8');
  const options = { project: true, licenses };
  assert.deepEqual(await publicationProblems(path => fetch(current + path), options), []);
  assert.deepEqual(await publicationProblems(path => fetch(earlier + path)), []);
  const stale = await publicationProblems(path => fetch(earlier + path), options);
  assert.equal(stale.length, 1);
  assert.match(stale[0], /EN.*Projektfassung.*DATENSCHUTZ_JSON/);
  assert.ok(!stale[0].includes(sample.contact));
  const changed = await publicationProblems(path => fetch(current + path), { ...options, licenses: licenses + 'new' });
  assert.equal(changed.length, 1);
  assert.match(changed[0], /Lizenz/);
  const transformed = await publicationProblems(async path => {
    const res = await fetch(current + path);
    if (path === '/datenschutz/?lang=en') return new Response('outdated', { headers: res.headers });
    if (path.startsWith('/impressum') && !path.endsWith('.json'))
      return new Response(await res.text() + '<script src="/decode.js"></script>', { headers: res.headers });
    return res;
  }, options);
  assert.equal(transformed.length, 2);
  assert.match(transformed.join(), /Impressum.*EN/);
});

test('release checks reject stale client entry files and missing fingerprints', () => {
  const shipped = readFileSync(new URL('../dist/index.html', import.meta.url), 'utf8');
  assert.equal(sameClient(shipped, shipped), true);
  for (const extension of ['js', 'css']) {
    const changed = shipped.replace(new RegExp('assets/index-[\\w-]+\\.' + extension), 'assets/index-older.' + extension);
    assert.equal(sameClient(changed, shipped), false);
  }
  assert.equal(sameClient('', ''), false);
});

test('privacy page and JSON notice agree without login, scripts or a game session', async t => {
  const origin = await start(t);
  for (const [suffix, title] of [['', 'Datenschutz'], ['/?room=ignored', 'Datenschutz'], ['?lang=en', 'Privacy']]) {
    const path = origin + '/datenschutz' + suffix;
    const api = origin + '/api/datenschutz' + suffix.replace(/^\//, '');
    const page = await fetch(path, { redirect: 'error' });
    const data = await fetch(api, { redirect: 'error' });
    const solo = await fetch(origin + '/datenschutz.json' + suffix.replace(/^\//, ''), { redirect: 'error' });
    for (const response of [page, data, solo]) {
      assert.equal(response.status, 200);
      assert.equal(response.headers.get('cache-control'), response === page ? 'no-store, no-transform' : 'no-store');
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
    assert.match(page.headers.get('content-security-policy'), /^frame-ancestors 'self'; default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self'$/);
    assert.equal(data.headers.get('content-type'), 'application/json; charset=utf-8');
    const html = await page.text();
    const notice = await data.json();
    assert.deepEqual(await solo.json(), notice);
    assert.equal(notice.title, title);
    assert.match(notice.warning, /Entwurf|Draft/);
    assert.doesNotMatch(html, /Netzdachs|Cloudflare|iCloud Mail|playbuildandrace\.com|EDÖB|FDPIC/);
    assert.ok(html.includes(suffix.includes('en') ? '24 months' : '24 Monate'));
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

test('the project notice and approval status are identical on the website and both JSON endpoints', async t => {
  const previous = process.env.IMPRESSUM_ADDRESS;
  process.env.IMPRESSUM_ADDRESS = sample.address;
  t.after(() => {
    if (previous === undefined) delete process.env.IMPRESSUM_ADDRESS;
    else process.env.IMPRESSUM_ADDRESS = previous;
  });
  const origin = await start(t, '', '');
  for (const [query, facts] of [
    ['', ['Kinder und Jugendliche', 'Deutschland', '60-Sekunden', 'fünf Minuten', '45 Sekunden',
      '24 Monaten Inaktivität', '14 Tage', '90 Tagen nach Abschluss', '30 Tage', 'keinen festen Löschtermin',
      'ein Monat', 'EDÖB', 'Widerspruch und Widerruf', 'ersten Fahrtraining', 'persönliche Prüfung', 'archiviert']],
    ['?lang=en', ['Children and teens', 'Germany', '60-second', 'five minutes', '45 seconds',
      '24 months of inactivity', '14 days', '90 days after', '30 days', 'cannot confirm a fixed deletion date',
      'one month', 'FDPIC', 'Objections and withdrawal', 'first driving lesson', 'human review', 'are archived']],
  ]) {
    const page = await (await fetch(origin + '/datenschutz' + query)).text();
    const notice = await (await fetch(origin + '/api/datenschutz' + query)).json();
    const solo = await (await fetch(origin + '/datenschutz.json' + query)).json();
    assert.deepEqual(solo, notice);
    assert.equal('warning' in notice, !projectNotice.approved);
    assert.equal(page.includes('class="draft"'), !projectNotice.approved);
    if (!projectNotice.approved) assert.match(notice.warning, query ? /approval is pending/ : /Freigabe steht aus/);
    assert.doesNotMatch(page, /Offene Angaben|Pending information/);
    assert.ok(page.includes(sample.address));
    for (const text of [notice.intro, ...notice.sections.flat()])
      assert.ok(page.includes(text.replaceAll('&', '&amp;')));
    assert.equal(notice.sections[1][0], facts[0]);
    const text = notice.sections.slice(1).flat().join('\n');
    for (const term of [...facts, 'Palm Sprint', 'Netzdachs', 'Cloudflare', 'Apple iCloud Mail', 'COPPA', 'TDDDG',
      query ? 'older than 30 days' : 'älter als 30 Tage', query ? '30 minutes' : '30 Minuten',
      query ? 'Storage options' : 'Speicheroptionen']) {
      assert.ok(text.includes(term) && page.includes(term), term);
    }
    assert.doesNotMatch(text, /https?:\/\/|<script|@/i);
  }
});

test('project approval needs the postal address and never overrides an explicit deployment draft', () => {
  const full = imprintSections('', sample.address);
  const project = { project: true };
  const missing = privacyNotices(imprintSections('', '  '), '', project);
  assert.match(missing.de.warning, /Postanschrift/);
  assert.match(missing.en.warning, /postal address/);
  assert.equal(missing.de.warning.includes('Freigabe'), !projectNotice.approved);
  const draft = privacyNotices(full, JSON.stringify({ ...approved, approved: false }), project);
  assert.match(draft.de.warning, /Entwurf/);
  assert.match(draft.en.warning, /Draft/);
  assert.doesNotMatch(draft.de.sections.flat().join(' '), /Netzdachs/);
  assert.ok(draft.en.sections.flat().includes(approved.en.bases));
  const custom = privacyNotices(full, JSON.stringify(approved), project).de;
  assert.ok(!custom.warning);
  assert.doesNotMatch(custom.sections.flat().join(' '), /Offene Angaben|Netzdachs|Cloudflare|iCloud Mail/);
  assert.match(custom.sections.flat().join(' '), /24 Monate/);
  assert.throws(() => privacyNotices(full, '{"approved":true}', project), /DATENSCHUTZ_JSON/);
  const partial = imprintSections('', '', { ...sample, country: 'Test' });
  const pending = privacyNotices(partial, JSON.stringify(approved), project).de;
  assert.match(pending.warning, /Postanschrift/);
  assert.doesNotMatch(pending.warning, /Freigabe/);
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
