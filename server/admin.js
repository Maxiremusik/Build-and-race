import { randomBytes, timingSafeEqual } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { jsonEndpoint, problem, readJson } from './json-api.js';

const cookieName = '__Host-br-admin';
const attributes = '; Secure; HttpOnly; SameSite=Strict; Path=/';
const valid = key => typeof key === 'string' && /^[a-f0-9]{64}$/.test(key);
const matches = (a, b) => valid(a) && valid(b) && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const secret = () => randomBytes(32).toString('hex');
const assets = new Map([
  ['/admin', ['index.html', 'text/html']],
  ['/admin/', ['index.html', 'text/html']],
  ['/admin/portal.js', ['portal.js', 'text/javascript']],
  ['/admin/portal.css', ['portal.css', 'text/css']],
]);

function sameOrigin(req) {
  const { origin, host } = req.headers;
  const local = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host);
  return req.headers['x-admin-request'] === '1' && (origin === 'https://' + host ||
    (local && origin === 'http://' + host)) &&
    (!req.headers['sec-fetch-site'] || req.headers['sec-fetch-site'] === 'same-origin');
}

export function createAdmin(store, rooms, refreshRooms, intervene,
  { token, moderator, erasure, ttl = 1800000 }) {
  const sessions = new Map();
  const configured = valid(token) && valid(moderator) && token !== moderator &&
    (!erasure || (valid(erasure) && erasure !== moderator && erasure !== token));

  function expire() {
    const now = Date.now();
    for (const [id, session] of sessions) if (session.expires <= now) sessions.delete(id);
  }
  const maintenance = setInterval(() => {
    expire();
    try { store.purgeDecisions(); }
    catch { console.error('Entscheidungsprotokoll konnte nicht bereinigt werden.'); }
  }, 3600000).unref();

  // Separate rate limits from the public queue. Read the complete body before
  // authorizing, so a slow request cannot outlive a session or a logout.
  const api = jsonEndpoint('Verwaltung', (req, url) => url.pathname === '/admin/session',
    async (req, url, res) => {
      if (!configured) throw problem(503, 'Die Verwaltung ist nicht eingerichtet.');
      if (req.method !== 'POST' || !sameOrigin(req)) throw problem(403, 'Anfrage nicht erlaubt.');
      const body = await readJson(req, 2048);
      const id = req.headers.cookie?.split(/;\s*/).find(c => c.startsWith(cookieName + '='))?.slice(cookieName.length + 1);
      expire();
      if (url.pathname === '/admin/session' && body?.op === 'login') {
        const elevated = matches(body.key, erasure);
        if (!matches(body.key, moderator) && !elevated) throw problem(401, 'Anmeldung fehlgeschlagen.');
        sessions.delete(id);
        if (sessions.size >= 128) throw problem(429, 'Zu viele Sitzungen. Bitte später erneut anmelden.');
        const fresh = secret();
        const session = { erasure: elevated, csrf: secret(), expires: Date.now() + ttl };
        sessions.set(fresh, session);
        res.setHeader('Set-Cookie', cookieName + '=' + fresh + attributes + '; Max-Age=' + Math.ceil(ttl / 1000));
        return session;
      }
      const session = sessions.get(id);
      if (!session) throw problem(401, 'Sitzung abgelaufen. Bitte erneut anmelden.');
      if (url.pathname === '/admin/session' && body?.op === 'session') return session;
      if (!matches(req.headers['x-admin-csrf'], session.csrf)) throw problem(403, 'Bitte erneut anmelden.');
      if (url.pathname === '/admin/session') {
        if (body?.op !== 'logout') throw problem(400, 'Unbekannte Aktion.');
        sessions.delete(id);
        res.setHeader('Set-Cookie', cookieName + '=' + attributes + '; Max-Age=0');
        return { ok: true };
      }
      const result = store.admin(body, session.erasure, rooms);
      if (body.op !== 'act') return result;
      // No await between the transaction and the in-memory room update.
      if (result.change && result.change.action !== 'dismiss') refreshRooms(result.change);
      if (result.live) intervene(result.live);
      return { ok: true, report: result.report };
    });

  async function handle(req, res, url) {
    res.setHeader('X-Robots-Tag', 'noindex, nofollow');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; script-src 'self'; style-src 'self'; connect-src 'self'");
    if (url.pathname === '/admin/session' || url.pathname === '/api/community/moderation')
      return api(req, res, url);
    const asset = assets.get(url.pathname);
    if (!asset || !['GET', 'HEAD'].includes(req.method)) return res.writeHead(404).end();
    const content = await readFile(new URL('./admin/' + asset[0], import.meta.url));
    res.setHeader('Content-Type', asset[1] + '; charset=utf-8');
    res.setHeader('Content-Length', content.length);
    res.end(req.method === 'HEAD' ? undefined : content);
  }
  return { handle, close: () => clearInterval(maintenance) };
}
