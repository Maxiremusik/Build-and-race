import { createImprint } from './impressum.js';
import { createReadStream } from 'node:fs';
import { stat } from 'node:fs/promises';
import { resolve, extname, sep } from 'node:path';
import { getPlatformProfile } from '../shared/platform.js';

const mime = {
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
  '.glb': 'model/gltf-binary',
};
export function serve(root, metrics, leaderboard, community, imprintJson = process.env.IMPRESSUM_JSON) {
  const imprint = createImprint(imprintJson);
  const base = resolve(root);
  return async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    try {
      const url = new URL(req.url, 'http://localhost');
      if (imprint(req, res, url.pathname)) return;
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
      if (url.pathname === '/health' || url.pathname === '/metrics') {
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(
          JSON.stringify(url.pathname === '/health' ? { ok: true } : metrics()),
        );
        return;
      }
      const gameEntry =
        url.pathname === '/' || getPlatformProfile(url.pathname) === 'crazygames';
      const path = resolve(
        base,
        gameEntry ? 'index.html' : '.' + decodeURIComponent(url.pathname),
      );
      const relative = path.slice(base.length + 1);
      if (
        !path.startsWith(base + sep) ||
        relative.split(sep).some((s) => s.startsWith('.'))
      ) {
        res.writeHead(404).end();
        return;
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
      res.setHeader('Content-Length', info.size);
      res.setHeader(
        'Cache-Control',
        relative.startsWith('assets/')
          ? 'public, max-age=31536000, immutable'
          : 'no-cache',
      );
      if (req.method === 'HEAD') res.end();
      else
        createReadStream(path)
          .on('error', () => res.destroy())
          .pipe(res);
    } catch {
      if (!res.headersSent) res.writeHead(404);
      res.end();
    }
  };
}
