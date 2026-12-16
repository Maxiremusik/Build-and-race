import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';
import { readFileSync } from 'node:fs';
import { createLegalPages } from './server/legal.js';
import { redirectLander } from './server/http.js';
import { getPlatformProfile, configureEntry } from './shared/platform.js';

// Include the exact notices for the shipped JS and both local font families.
// The production image contains only dist/ and build/, not node_modules/.
const notices = [
  ['Build & Race', 'LICENSE'],
  ['Three.js', 'node_modules/three/LICENSE'],
  ['@noble/hashes', 'node_modules/@noble/hashes/LICENSE'],
  ['Barlow', 'node_modules/@fontsource/barlow/LICENSE'],
  ['Barlow Condensed', 'node_modules/@fontsource/barlow-condensed/LICENSE'],
  ['Vite (client helpers)', 'node_modules/vite/LICENSE.md'],
].map(([label, path]) => {
  let text = readFileSync(path, 'utf8');
  if (path.endsWith('LICENSE.md')) text = text.split('# Licenses of bundled dependencies')[0];
  return label + '\n' + '='.repeat(label.length) + '\n\n' + text.trimEnd() + '\n';
}).join('\n');

function gameEntry(server: ViteDevServer | PreviewServer) {
  const legal = createLegalPages();
  server.middlewares.use((req, res, next) => {
    if (!req.url) return next();
    const pathname = req.url.split('?', 1)[0];
    if (legal(req, res, pathname)) return;
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (redirectLander(new URL(req.url, 'http://localhost'), res)) return;
      if (pathname === '/licenses.txt') {
        res.writeHead(200, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(req.method === 'HEAD' ? undefined : notices);
        return;
      }
      if (getPlatformProfile(pathname) === 'crazygames')
        req.url = '/index.html' + req.url.slice(pathname.length);
    }
    next();
  });
}

export default defineConfig({
  // Both game entries share the same public files, chunks and module preloads.
  base: './',
  appType: 'mpa',
  plugins: [
    {
      name: 'game-entry',
      generateBundle() {
        this.emitFile({ type: 'asset', fileName: 'licenses.txt', source: notices });
      },
      transformIndexHtml: html => configureEntry(html, process.env.GAME_BACKEND),
      configureServer: gameEntry,
      configurePreviewServer: gameEntry,
    },
  ],
  server: {
    host: '0.0.0.0',
    proxy: {
      '/ws': { target: 'ws://127.0.0.1:3001', ws: true },
      '/health': 'http://127.0.0.1:3001',
      '/api': 'http://127.0.0.1:3001',
      '/admin': 'http://127.0.0.1:3001',
    },
  },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 650,
    // Keep the engine cacheable across changes to the game's shaders.
    rolldownOptions: {
      output: {
        banner: '/*! Build & Race | License notices: ../licenses.txt */',
        codeSplitting: {
          groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
});
