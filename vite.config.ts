import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import {defineConfig} from 'vitest/config';

export default defineConfig(() => {
  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
      },
    },
    test: {
      // Browser tests in e2e/ run with Playwright (npm run test:e2e), not here.
      include: ['src/**/*.test.ts'],
      // Same time zone as the user, so "one day early" bugs show up in tests.
      env: { TZ: 'America/Argentina/Buenos_Aires' },
    },
    server: {
      hmr: process.env.DISABLE_HMR !== 'true',
    },
  };
});
