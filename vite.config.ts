import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// Relative base ('./') lets the production build run from any GitHub Pages
// project path (e.g. https://<user>.github.io/StudioLab/) without rewriting
// asset URLs. Hash-based routing means no server-side SPA fallback is needed.
export default defineConfig(({ command }) => ({
  base: command === 'build' ? './' : '/',
  plugins: [react()],
  server: {
    host: '127.0.0.1',
    port: 5173,
  },
}));
