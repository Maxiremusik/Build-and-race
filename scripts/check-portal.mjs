// Read-only acceptance on the final public origin, including any CDN rules.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { isDeepStrictEqual } from 'node:util';
import { portalPolicy, webPolicy } from '../build/server/http.js';
import { publicationProblems, sameClient } from './check-publication.mjs';

assert.ok(process.argv.length === 3 || (process.argv.length === 4 && process.argv[3] === '--release'),
  'Aufruf: node scripts/check-portal.mjs https://DOMAIN [--release]');
const site = new URL(process.argv[2]);
assert.ok(site.protocol === 'https:' && site.href === site.origin + '/',
  'Die endgültige HTTPS-Adresse ohne Pfad oder Parameter angeben.');
const policy = portalPolicy(process.env.CRAZYGAMES_FRAME_ANCESTORS);
const request = (path, method = 'GET') => fetch(new URL(path, site), {
  method, redirect: 'error', signal: AbortSignal.timeout(10000),
});

// Report all affected entries in a single run. Never print response bodies,
// including HTML, forwarded header values or JSON parser error excerpts.
const problems = new Map();
function problem(message, target) {
  if (!problems.has(message)) problems.set(message, []);
  if (target) problems.get(message).push(target);
}

const release = process.argv[3] === '--release';
let shipped;
if (release) {
  shipped = await readFile(new URL('../dist/index.html', import.meta.url), 'utf8');
  const notices = await publicationProblems(request, {
    project: site.hostname === 'playbuildandrace.com',
    licenses: await readFile(new URL('../dist/licenses.txt', import.meta.url), 'utf8'),
  });
  for (const message of notices) problem(message);
  if (policy !== portalPolicy('crazygames'))
    problem('Den offiziellen Frame-Satz für Web und Apps mit CRAZYGAMES_FRAME_ANCESTORS=crazygames prüfen.');
}

async function checkEntry(path, method) {
  const target = method + ' ' + path;
  let response, html;
  try {
    response = await request(path, method);
    html = await response.text();
  } catch {
    return problem('HTTPS-Abruf fehlgeschlagen oder umgeleitet.', target);
  }
  const { status, headers } = response;
  if (status !== 200) return problem('Unerwarteter HTTP-Status ' + status + '.', target);
  if (method === 'GET') {
    if (!html.includes('id="app"')) problem('Spiel fehlt.', target);
    if (release && !sameClient(html, shipped))
      problem('Ausgelieferte JS- oder CSS-Version weicht vom lokalen Build ab.', target);
    if (release && path !== '/' &&
        /<a\b[^>]*\bhref\s*=\s*["']https:\/\/maxiremusik\.dev\/?["']/i.test(html))
      problem('Zusätzlicher externer Link in der ausgelieferten Portalroute.', target);
  } else if (html) problem('HEAD liefert einen Antworttext.', target);
  if (!/^text\/html\b/.test(headers.get('content-type'))) problem('HTML-Inhaltstyp fehlt.', target);
  if (!/\bno-cache\b/.test(headers.get('cache-control'))) problem('HTML-Revalidierung fehlt.', target);
  // Multiple CSP fields are enforced together. Check the full final policy.
  if (headers.get('content-security-policy') !== (path === '/' ? webPolicy : policy))
    problem('Content-Security-Policy weicht vom Serverbuild ab.', target);
  if (headers.get('x-frame-options') !== (path === '/' ? 'SAMEORIGIN' : null))
    problem('X-Frame-Options passen nicht zur Route.', target);
}

for (const path of ['/', '/crazygames', '/crazygames/', '/crazygames?room=TEST']) {
  for (const method of ['GET', 'HEAD']) await checkEntry(path, method);
}
try {
  const health = await request('/health');
  if (health.status !== 200 || !isDeepStrictEqual(await health.json(), { ok: true }))
    problem('Healthcheck fehlgeschlagen.');
} catch {
  problem('Healthcheck konnte nicht gelesen werden.');
}
try {
  if ((await request('/metrics', 'HEAD')).status !== 404) problem('Öffentliche Metriksperre prüfen.');
} catch {
  problem('Öffentliche Metriksperre konnte nicht geprüft werden.');
}

if (problems.size) {
  for (const [message, targets] of problems) console.error(message, targets.join(', '));
  process.exitCode = 1;
} else {
  console.log(site.origin, 'GET und HEAD, Frame-Schutz, Cache, Healthcheck und interne Metriken geprüft.');
  console.log(policy.split(';')[0]);
  if (release) console.log('Clientversion, Impressum, Datenschutz DE/EN und Lizenzen technisch geprüft. Inhaltliche Freigabe separat bestätigen.');
}
