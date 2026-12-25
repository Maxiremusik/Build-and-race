import { isDeepStrictEqual } from 'node:util';
import { privacyNotices } from '../build/server/privacy.js';

// Public responses only. Return categories, never bodies, contact details or
// JSON parsing errors (which can include excerpts of the response).
const present = value => typeof value === 'string' && value.trim().length > 0;
const escape = text => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
// Only known draft passages from the previous project template. The script
// cannot judge new wording or replace the operator's review.
const draftPassages = [
  'Frist beim Hoster ist noch unbestätigt', 'Umsetzung muss noch geprüft werden',
  'bei Netzdachs sind die Fristen noch nicht bestätigt', 'Werbepartner sind noch zu prüfen',
  'actual retention period is still unconfirmed', 'Implementation still needs to be checked',
  'Netzdachs logs still need confirmation', 'advertising partners still need verification',
];

export async function publicationProblems(request, { project = false, licenses } = {}) {
  const problems = [];
  async function load(path, type) {
    const response = await request(path);
    if (response.status !== 200 || !response.headers.get('content-type')?.startsWith(type) ||
        response.headers.has('set-cookie')) throw Error();
    return type === 'application/json' ? response.json() : response.text();
  }
  async function page(path, suffix = '') {
    const [html, alternate, content, dialog] = await Promise.all([
      load(path + suffix, 'text/html'),
      load(path + '/' + suffix, 'text/html'),
      load(path + '.json' + suffix, 'application/json'),
      load('/api' + path + suffix, 'application/json'),
    ]);
    if (!isDeepStrictEqual(content, dialog)) throw Error();
    return { html, content, scriptless: html === alternate && !/<script\b/i.test(html) };
  }
  let contact, expected;
  try {
    const { html, content, scriptless } = await page('/impressum');
    if (!['Anbieter', 'Anschrift', 'Kontakt'].every((title, i) =>
      content[i]?.[0] === title && present(content[i][1])) ||
      content.some(([field]) => field === 'Hinweis')) throw Error();
    contact = content.slice(0, 3).map(([, value]) => value).join('\n');
    // The address is installation-specific. Reconstruct the shipped notices
    // using the public contact, without reading local .env overrides.
    if (project) {
      expected = privacyNotices(content, '', { project: true });
      // Approval can be supplied by the deployment. Check the live draft flag
      // separately below and compare the actual texts in both languages.
      for (const notice of Object.values(expected)) delete notice.warning;
    }
    if (!scriptless || !content.slice(0, 3).every(([, value]) =>
      html.includes('<p>' + escape(value) + '</p>'))) throw Error();
  } catch {
    problems.push('Impressum, Anschrift und Kontakt in Seite und JSON-Antwort prüfen.');
  }
  for (const [lang, suffix, title, lastSection] of [
    ['de', '', 'Datenschutz', 'Deine Rechte'],
    ['en', '?lang=en', 'Privacy', 'Your rights'],
  ]) {
    try {
      const { html, content, scriptless } = await page('/datenschutz', suffix);
      if (content.warning || html.includes('class="draft"')) {
        problems.push('Datenschutz ' + lang.toUpperCase() + ' ist noch als Entwurf gekennzeichnet.');
        continue;
      }
      if (draftPassages.some(passage => html.includes(passage))) {
        problems.push('Datenschutz ' + lang.toUpperCase() + ' enthält noch offene Angaben aus der Vorlage.');
        continue;
      }
      if (expected && !isDeepStrictEqual(content, expected[lang])) {
        problems.push('Datenschutz ' + lang.toUpperCase() +
          ' weicht von der Projektfassung ab. Serverversion und DATENSCHUTZ_JSON prüfen.');
        continue;
      }
      if (!scriptless || content.title !== title || !html.includes('<html lang="' + lang + '">') ||
          !html.includes('<h1>' + title + '</h1>') || !present(content.intro) || !html.includes(escape(content.intro)) ||
          !content.sections.some(([heading]) => heading === lastSection) ||
          !content.sections.every(items => items.length >= 2 &&
            items.every(value => present(value) && html.includes(escape(value)))) ||
          (contact && !content.sections[0][1].endsWith('\n' + contact))) throw Error();
    } catch {
      problems.push('Datenschutz ' + lang.toUpperCase() + ' fehlt oder Seite und JSON-Antwort weichen ab.');
    }
  }
  try {
    const text = await load('/licenses.txt', 'text/plain');
    if ((licenses !== undefined && text !== licenses) ||
        !['Three.js', '@noble/hashes', 'Barlow Condensed', 'Vite', 'SIL OPEN FONT LICENSE',
      'Permission is hereby granted'].every(term => text.includes(term))) throw Error();
  } catch {
    problems.push('Lizenzhinweise des Browserbuilds fehlen oder sind unvollständig.');
  }
  return problems;
}

// Vite fingerprints the entry module and stylesheet. A previous version can
// otherwise serve valid HTTP headers and internally consistent legal pages.
export function sameClient(html, shipped) {
  const files = source => [...source.matchAll(
    /<(?:script|link)\b[^>]*?\b(?:src|href)=["'](?:\.\/|\/)?(assets\/index-[\w-]+\.(?:js|css))["']/gi
  )].map(match => match[1]).sort();
  const expected = files(shipped);
  return expected.some(name => name.endsWith('.js')) && expected.some(name => name.endsWith('.css')) &&
    isDeepStrictEqual(files(html), expected);
}
