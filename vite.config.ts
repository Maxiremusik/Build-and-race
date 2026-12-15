import { defineConfig, type PreviewServer, type ViteDevServer } from 'vite';
import { getPlatformProfile } from './shared/platform.js';

function gameEntry(server: ViteDevServer | PreviewServer) {
  server.middlewares.use((req, _res, next) => {
    if (req.url && (req.method === 'GET' || req.method === 'HEAD')) {
      const pathname = req.url.split('?', 1)[0];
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
