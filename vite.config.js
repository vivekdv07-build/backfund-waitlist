import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = fileURLToPath(new URL('.', import.meta.url));

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    strictPort: true
  },
  build: {
    rollupOptions: {
      input: {
        main: resolve(projectRoot, 'index.html'),
        mvp: resolve(projectRoot, 'mvp.html'),
        privacy: resolve(projectRoot, 'privacy.html'),
        terms: resolve(projectRoot, 'terms.html'),
        cookies: resolve(projectRoot, 'cookies.html'),
        grievance: resolve(projectRoot, 'grievance.html')
      }
    }
  },
  test: {
    environment: 'node',
    globals: false,
    setupFiles: ['./tests/setup.js'],
    include: ['tests/**/*.test.{js,jsx}']
  }
});
