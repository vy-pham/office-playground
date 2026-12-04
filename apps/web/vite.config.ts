import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    port: 5173,
    // The web app calls `/api/*`; in development Vite forwards it to the API server.
    proxy: {
      '/api': {
        target: process.env.API_PROXY_TARGET ?? 'http://localhost:4000',
        rewrite: (path) => path.replace(/^\/api/, ''),
        // Realtime socket at /api/ws.
        ws: true,
      },
    },
  },
});
