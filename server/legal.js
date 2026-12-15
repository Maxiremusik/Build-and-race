import { imprintSections } from './impressum.js';
import { privacyNotices } from './privacy.js';

const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');

function page(title, lang, body, links = '') {
  const home = lang === 'en' ? 'Go to Race Hub' : 'Zum Race Hub';
  return `<!doctype html>
<html lang="${lang}">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>${title} · Build &amp; Race</title>
  <link rel="icon" href="/assets/mark.svg">
  <style>
    body { margin: auto; max-width: 48rem; padding: 0 5vw 2rem; background: #101216;
      color: #f7f8fa; font: 1rem/1.55 system-ui, sans-serif; overflow-wrap: anywhere }
    nav { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap; column-gap: 1rem;
      border-bottom: 1px solid #41464f; padding: .5rem 0 }
    strong { display: flex; gap: .6rem; align-items: center; font-weight: 800; font-style: italic }
    a { color: #82dfc8; padding: .7rem 0; text-underline-offset: .25em }
    a:focus-visible { outline: 3px solid currentColor; outline-offset: 3px }
    h1 { font-size: clamp(2rem, 5vw, 3rem); margin: .5em 0 }
    h2 { font-size: 1.125rem; margin: 0; color: #ff8059 }
    section { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      gap: 1rem; border-top: 1px solid #33373f; padding: 1rem 0 }
    p { white-space: pre-line; margin: 0 }
    .intro { max-width: 66ch; margin-bottom: 1.2rem; font-size: 1.1rem }
    .draft { border-left: .25rem solid #ff8059; background: #292122; padding: .75rem 1rem; margin-bottom: 1rem }
    details { border-top: 1px solid #41464f }
    summary { padding: .85rem 0; font-weight: 700; color: #82dfc8; cursor: pointer }
    summary:focus-visible { outline: 3px solid currentColor; outline-offset: 2px }
    details p { margin-bottom: 1rem; max-width: 68ch }
    @media (max-height: 28rem) {
      nav { padding: 0 }
      h1 { font-size: 1.75rem; margin: .25em 0 }
      section { padding: .5rem 0 }
    }
    @media (max-width: 36rem) { section { display: block } }
  </style>
</head>
<body>
  <nav><strong><img src="/assets/mark.svg" width="32" alt="">BUILD &amp; RACE</strong>
    ${links}<a href="/">${home} →</a></nav>
  <main>${body}</main>
</body>
</html>`;
}

function imprintPage(sections) {
  return page('Impressum und Kontakt', 'de', '<h1>Impressum</h1>' +
    sections.map(([title, text]) =>
      `<section><h2>${title}</h2><p>${escape(text)}</p></section>`).join('') +
    '<a href="/licenses.txt">Lizenzen · Licenses</a>');
}

function privacyPage({ title, intro, warning, sections }, lang) {
  const links = lang === 'en'
    ? '<a href="/datenschutz" lang="de">Deutsch</a><a href="/impressum">Legal notice</a>'
    : '<a href="/datenschutz?lang=en" lang="en">English</a><a href="/impressum">Impressum</a>';
  return page(title, lang,
    `<h1>${title}</h1><p class="intro">${intro}</p>` +
    (warning ? `<p class="draft">${warning}</p>` : '') +
    sections.map(([heading, ...paragraphs], i) =>
      `<details${i === 0 ? ' open' : ''}><summary>${heading}</summary>` +
      paragraphs.map(text => `<p>${escape(text)}</p>`).join('') + '</details>').join(''), links);
}

export function createLegalPages(imprintJson = process.env.IMPRESSUM_JSON, privacyJson = process.env.DATENSCHUTZ_JSON) {
  const imprint = imprintSections(imprintJson, process.env.IMPRESSUM_ADDRESS);
  // A replacement imprint must not inherit the Swiss operator's infrastructure.
  const privacy = privacyNotices(imprint, privacyJson, { project: !imprintJson });
  const pages = {
    '/impressum': imprintPage(imprint),
    '/api/impressum': JSON.stringify(imprint),
    '/datenschutz': privacyPage(privacy.de, 'de'),
    '/api/datenschutz': JSON.stringify(privacy.de),
    '/datenschutz?lang=en': privacyPage(privacy.en, 'en'),
    '/api/datenschutz?lang=en': JSON.stringify(privacy.en),
  };
  return (req, res, path) => {
    // Standalone notices remain available when the game API is disabled.
    if (path === '/impressum.json') path = '/api/impressum';
    if (path === '/datenschutz.json') path = '/api/datenschutz';
    if (path === '/impressum/' || path === '/datenschutz/') path = path.slice(0, -1);
    if (!Object.hasOwn(pages, path)) return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return true;
    }
    const api = path.startsWith('/api/');
    if (!api) {
      res.setHeader('Content-Security-Policy',
        "frame-ancestors 'self'; default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline'; img-src 'self'");
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    if (path.endsWith('/datenschutz') && new URL(req.url, 'http://localhost').searchParams.get('lang') === 'en')
      path += '?lang=en';
    const body = pages[path];
    res.writeHead(200, {
      'Content-Type': (api ? 'application/json' : 'text/html') + '; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      // Preserve the plain-text contact through the CDN. Email rewriting
      // would require a decoder script on these intentionally scriptless pages.
      'Cache-Control': api ? 'no-store' : 'no-store, no-transform',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}
