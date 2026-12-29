import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

// The UI dev server. API calls go to the local Fastify server (server/main.ts).
export default defineConfig({
  root: 'ui',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    proxy: { '/api/': 'http://127.0.0.1:5174' },
  },
});
