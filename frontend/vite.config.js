import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      '/api': {
        target: 'http://localhost:5000',
        changeOrigin: true,
        // Vite attaches its own (very noisy) error handler right AFTER configure() runs, so we ignore any
        // later 'error' listener and use our own: one short hint when the API is really down, and silence
        // for the live-notification stream, whose connection is cut on every restart or tab close.
        configure: (proxy) => {
          let lastWarn = 0;
          const mine = (err, req, res) => {
            const isStream = req.url?.includes('/notifications/stream');
            if (!isStream && Date.now() - lastWarn > 10000) {
              lastWarn = Date.now();
              console.warn(`\n[api] Cannot reach the API on port 5000 (${err.code}). Start it with "npm run dev:api" (or run "npm run dev" in the project root) and make sure MongoDB is running.\n`);
            }
            if (res && typeof res.writeHead === 'function' && !res.headersSent) {
              res.writeHead(502, { 'Content-Type': 'application/json' });
              res.end(JSON.stringify({ error: { code: 'API_DOWN', message: 'The API server is not reachable. Make sure the backend is running.' } }));
            } else res?.end?.();
          };
          const originalOn = proxy.on.bind(proxy);
          originalOn('error', mine);
          proxy.on = (event, handler) => (event === 'error' ? proxy : originalOn(event, handler));
        },
      },
    },
  },
  build: {
    rollupOptions: {
      output: { manualChunks: { vendor: ['react', 'react-dom', 'react-router-dom', '@reduxjs/toolkit', 'react-redux'], charts: ['recharts'] } },
    },
  },
});
