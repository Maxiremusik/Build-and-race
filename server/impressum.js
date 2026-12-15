import publicContact from './impressum.public.json' with { type: 'json' };

const fields = {
  provider: 'Anbieter',
  address: 'Anschrift',
  contact: 'Kontakt',
  representative: 'Vertretung',
  register: 'Register',
  identifiers: 'Identifikationsnummern',
  editorial: 'Redaktionelle Verantwortung',
  additional: 'Weitere Angaben',
};

export function imprintSections(raw, address = '', contact = publicContact) {
  // A custom deployment replaces the entire public record to avoid mixing operators.
  if (!raw) {
    const postal = address.trim();
    const sections = [
      [fields.provider, contact.provider],
      postal ? [fields.address, postal] : ['Land', contact.country],
      [fields.contact, contact.contact],
    ];
    if (!postal) sections.push(['Hinweis', 'Die vollständige Postanschrift fehlt noch.']);
    return sections;
  }

  let data;
  try {
    data = JSON.parse(raw);
  } catch {
    // Do not include the input in error logs.
    throw Error('IMPRESSUM_JSON enthält ungültiges JSON.');
  }
  if (!data || typeof data !== 'object' || Array.isArray(data) ||
      Object.entries(data).some(([key, value]) => !Object.hasOwn(fields, key) || typeof value !== 'string'))
    throw Error('IMPRESSUM_JSON enthält unbekannte Felder oder ungültige Werte.');
  for (const key of ['provider', 'address', 'contact']) {
    if (!data[key]?.trim()) throw Error('IMPRESSUM_JSON benötigt das Feld ' + key);
  }
  return Object.entries(fields)
    .filter(([key]) => data[key]?.trim())
    .map(([key, title]) => [title, data[key].trim()]);
}

function page(sections) {
  const escape = (text) => text.replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;');
  return `<!doctype html>
<html lang="de">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Impressum und Kontakt · Build &amp; Race</title>
  <link rel="icon" href="/assets/mark.svg">
  <style>
    body { margin: auto; max-width: 48rem; padding: 0 5vw 2rem; background: #101216;
      color: #f7f8fa; font: 1rem/1.55 system-ui, sans-serif; overflow-wrap: anywhere }
    nav { display: flex; align-items: center; justify-content: space-between; flex-wrap: wrap;
      border-bottom: 1px solid #41464f; padding: .5rem 0 }
    strong { display: flex; gap: .6rem; align-items: center; font-weight: 800; font-style: italic }
    a { color: #82dfc8; padding: .7rem 0; text-underline-offset: .25em }
    a:focus-visible { outline: 3px solid currentColor; outline-offset: 3px }
    h1 { font-size: clamp(2rem, 5vw, 3rem); margin: .5em 0 }
    h2 { font-size: 1.125rem; margin: 0; color: #ff8059 }
    section { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 2fr);
      gap: 1rem; border-top: 1px solid #33373f; padding: 1rem 0 }
    p { white-space: pre-line; margin: 0 }
    @media (max-height: 28rem) {
      nav { padding: 0 }
      h1 { font-size: 1.75rem; margin: .25em 0 }
      section { padding: .5rem 0 }
    }
    @media (max-width: 36rem) { section { display: block } }
  </style>
</head>
<body>
  <nav aria-label="Spiel"><strong><img src="/assets/mark.svg" width="32" alt="">BUILD &amp; RACE</strong>
    <a href="/">Zum Race Hub →</a></nav>
  <main>
    <h1>Impressum</h1>
    ${sections.map(([title, text]) =>
      `<section><h2>${title}</h2><p>${escape(text)}</p></section>`).join('\n    ')}
  </main>
</body>
</html>`;
}

export function createImprint(raw) {
  const sections = imprintSections(raw, process.env.IMPRESSUM_ADDRESS);
  const html = page(sections);
  const json = JSON.stringify(sections);
  return (req, res, path) => {
    const api = path === '/api/impressum' || path === '/impressum.json';
    if (!api && path !== '/impressum' && path !== '/impressum/') return false;
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.writeHead(405, { Allow: 'GET, HEAD' }).end();
      return true;
    }
    if (!api) {
      res.setHeader('Content-Security-Policy', "frame-ancestors 'self'");
      res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    }
    const body = api ? json : html;
    res.writeHead(200, {
      'Content-Type': (api ? 'application/json' : 'text/html') + '; charset=utf-8',
      'Content-Length': Buffer.byteLength(body),
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      'X-Robots-Tag': 'noindex',
    });
    res.end(req.method === 'HEAD' ? undefined : body);
    return true;
  };
}
