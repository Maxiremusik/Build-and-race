import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';
import { createLegalPages } from './server/legal.js';
import { getPlatformProfile, configureEntry } from './shared/platform.js';

function gameEntry(server: ViteDevServer | PreviewServer) {
  const legal = createLegalPages();
  server.middlewares.use((req, res, next) => {
    if (!req.url) return next();
    const pathname = req.url.split('?', 1)[0];
    if (legal(req, res, pathname)) return;
    if (req.method === 'GET' || req.method === 'HEAD') {
      if (getPlatformProfile(pathname) === 'crazygames')
        req.url = '/index.html' + req.url.slice(pathname.length);
    }
    next();
  });
}

export default defineConfig({
  // Both game entries share the same public files, chunks and module preloads.
  base: '/',
  appType: 'mpa',
  plugins: [
    {
      name: 'game-entry',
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
        codeSplitting: {
          groups: [{ name: 'three', test: /[\\/]node_modules[\\/]three[\\/]/ }],
        },
      },
    },
  },
});
