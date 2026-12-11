import { defineConfig } from 'vite';
export default defineConfig({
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
    rollupOptions: { output: { manualChunks: { three: ['three'] } } },
  },
});
