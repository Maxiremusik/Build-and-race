import { createLegalPages } from './legal.js';
import { createReadStream } from 'node:fs';
import { readFile, stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { CRAZYGAMES_SDK_URL, getPlatformProfile, backendMode, configureEntry } from '../shared/platform.js';

const mime = {
  '.txt': 'text/plain; charset=utf-8',
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.ico': 'image/x-icon',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
  '.wav': 'audio/wav',
  '.mp3': 'audio/mpeg',
  '.mp4': 'video/mp4',
  '.glb': 'model/gltf-binary',
};
// Use the configured DNS name only, never the request Host or invitation data.
export function publicSite(domain = 'playbuildandrace.com') {
  if (domain.length > 253 || domain.split('.').some(label =>
    !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)))
    throw new Error('DOMAIN must be a DNS name without protocol, port or path');
  const home = new URL('https://' + domain).href;
  const game = {
    '@context': 'https://schema.org',
    '@type': 'VideoGame',
    name: 'Build & Race',
    url: home,
    inLanguage: 'de',
    genre: 'Rennspiel',
    gamePlatform: 'Webbrowser',
    playMode: ['https://schema.org/SinglePlayer', 'https://schema.org/MultiPlayer'],
  };
  return {
    head: `<link rel="canonical" href="${home}" />
    <script type="application/ld+json">${JSON.stringify(game)}</script>`,
    robots: `User-agent: *\nAllow: /\nSitemap: ${home}sitemap.xml\n`,
    sitemap: `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
  <url><loc>${home}</loc></url>
</urlset>
`,
  };
}

function sendText(req, res, type, body) {
  res.setHeader('Content-Type', type + '; charset=utf-8');
  res.setHeader('Content-Length', Buffer.byteLength(body));
  res.setHeader('Cache-Control', 'no-cache');
  res.end(req.method === 'HEAD' ? undefined : body);
}

// An explicit preset, never a wildcard parser. The outer iOS WebView and
// inner HTTPS game frame are both ancestors of the self-hosted document.
export function portalPolicy(config = '') {
  const parents = new Set(["'self'"]);
  for (const item of config.split(',')) {
    const origin = item.trim();
    if (!origin) continue;
    if (origin === 'crazygames') {
      parents.add('*.crazygames.com');
      parents.add('capacitor://*.crazygames.com');
      continue;
    }
    // URL also accepts wildcards and some CSP delimiters in hostnames.
    if (!/^https:\/\/[a-z0-9.-]+(?::\d+)?$/i.test(origin) || !URL.canParse(origin) ||
        new URL(origin).hostname.split('.').some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)))
      throw Error('CRAZYGAMES_FRAME_ANCESTORS erwartet HTTPS-Ursprünge ohne Pfad.');
    parents.add(new URL(origin).origin);
  }
  return gamePolicy([...parents].join(' '), true);
}

function gamePolicy(parents, portal) {
  return [
    "frame-ancestors " + parents,
    "default-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    // Only the early download error handler in index.html needs inline script.
    "script-src 'self' 'sha256-mEzZ5B6X32EoNjgmOdL5KcU6HWKZq/8BDH1eaksr0P4='" +
      (portal ? ' ' + CRAZYGAMES_SDK_URL : ''),
    // HTML5 v3 injects two fixed style elements (safe areas, banner layout)
    // even when ads are off. Only the portal needs these exact styles.
    "style-src 'self'" + (portal
      ? " 'sha256-6e57hN+En2I6c6YP75mAUySqvXb/yCvB55YjGe/gcbA=' 'sha256-QU/jgq2vAgHsklirQMhwVpCOV6AHCK9rAMG67Hf38TA='"
      : ''),
    "style-src-attr 'unsafe-inline'",
    "img-src 'self' data:",
    "font-src 'self'",
    "media-src 'self'",
    "connect-src 'self'",
  ].join('; ');
}

export const webPolicy = gamePolicy("'self'", false);

// Some browser links arrive at /lander. Always return to this game origin,
// keeping invitation parameters and ignoring any suggested redirect target.
export function redirectLander(url, res) {
  if (url.pathname !== '/lander' && url.pathname !== '/lander/') return false;
  res.writeHead(302, {
    Location: '/' + url.search,
    'Cache-Control': 'no-store',
    'X-Robots-Tag': 'noindex',
  }).end();
  return true;
}

// Only direct loopback requests, including IPv4-mapped loopback in Docker.
// A proxy can itself use loopback, so also reject forwarded requests.
export function localMetrics(req) {
  const peer = req.socket.remoteAddress;
  return ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(peer) &&
    !Object.keys(req.headers).some(key => key === 'forwarded' || key === 'x-real-ip' || key.startsWith('x-forwarded-'));
}

export function serve(root, metrics, leaderboard, community, site, portalCsp,
  imprintJson, privacyJson, admin, backend = process.env.GAME_BACKEND) {
  backend = backendMode(backend);
  const legal = createLegalPages(imprintJson, privacyJson);
  const base = resolve(root);
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    try {
      const url = new URL(req.url, 'http://localhost');
      if (admin && (url.pathname === '/admin' || url.pathname.startsWith('/admin/') ||
          (url.pathname === '/api/community/moderation' && req.headers['x-admin-request']))) {
        await admin(req, res, url);
        return;
      }
      const publicHome = url.pathname === '/' && !url.search;
      if (url.pathname.startsWith('/api/') || ['/metrics', '/health'].includes(url.pathname))
        res.setHeader('X-Robots-Tag', 'noindex');
      if (legal(req, res, url.pathname)) return;
      if (community && url.pathname.startsWith('/api/community/')) {
        await community(req, res, url);
        return;
      }
      if (leaderboard && (url.pathname === '/api/leaderboard' || url.pathname === '/api/leaderboard/query' ||
          url.pathname.startsWith('/api/leaderboard/replay/'))) {
        await leaderboard(req, res, url);
        return;
      }
      if (!['GET', 'HEAD'].includes(req.method)) {
        res.writeHead(405).end();
        return;
      }
      if (redirectLander(url, res)) return;
      if (url.pathname === '/health' || url.pathname === '/metrics') {
        // Keep metrics internal even if the proxy and Node normalise paths differently.
        if (url.pathname === '/metrics' && !localMetrics(req)) {
          res.writeHead(404).end();
          return;
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(url.pathname === '/health' ? { ok: true } : metrics()),
        );
        return;
      }
      if (url.pathname === '/robots.txt')
        return sendText(req, res, 'text/plain', site.robots);
      if (url.pathname === '/sitemap.xml')
        return sendText(req, res, 'application/xml', site.sitemap);
      const portal = getPlatformProfile(url.pathname) === 'crazygames';
      const path = resolve(
        base,
        url.pathname === '/' || portal ? 'index.html' : '.' + decodeURIComponent(url.pathname),
      );
      const relative = path.slice(base.length + 1);
      if (
        !path.startsWith(base + sep) ||
        relative.split(sep).some((s) => s.startsWith('.'))
      ) {
        res.writeHead(404).end();
        return;
      }
      // Also cover direct and URL-encoded requests for /index.html.
      if (relative === 'index.html') {
        const html = configureEntry(await readFile(path, 'utf8'), backend);
        res.setHeader('Content-Security-Policy', portal ? portalCsp : webPolicy);
        if (!portal) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
        if (!publicHome) res.setHeader('X-Robots-Tag', 'noindex');
        return sendText(req, res, 'text/html', publicHome
          ? html.replace('</head>', site.head + '\n  </head>')
          : html);
      }
      const info = await stat(path);
      if (!info.isFile()) {
        res.writeHead(404).end();
        return;
      }
      res.setHeader(
        'Content-Type',
        mime[extname(path)] ?? 'application/octet-stream',
      );
      let range;
      if (extname(path) === '.mp4') {
        res.setHeader('Accept-Ranges', 'bytes');
        // Safari probes the video with a short range before starting playback.
        const bytes = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range ?? '');
        if (bytes) {
          const start = Number(bytes[1]);
          const end = bytes[2] ? Math.min(Number(bytes[2]), info.size - 1) : info.size - 1;
          if (start > end) {
            res.writeHead(416, { 'Content-Range': 'bytes */' + info.size }).end();
            return;
          }
          range = { start, end };
          res.statusCode = 206;
          res.setHeader('Content-Range', `bytes ${start}-${end}/${info.size}`);
        }
      }
      res.setHeader('Content-Length', range ? range.end - range.start + 1 : info.size);
      res.setHeader(
        'Cache-Control',
        /^assets\/[^/]+-[\w-]{8}\.(js|css)$/.test(relative)
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
      if (req.method === 'HEAD') res.end();
      else
        createReadStream(path, range)
          .on('error', () => res.destroy())
          .pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  };
}
