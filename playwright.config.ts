import { defineConfig, devices } from '@playwright/test';
import os from 'node:os';
import path from 'node:path';

// Browser tests: they open the real app in local mode (no Google account) on
// port 3123 and save to a throwaway file in the system temp folder, never to
// data/finanzas.json. Run with: npm run test:e2e
const PORT = 3123;
export const E2E_DATA_FILE = path.join(os.tmpdir(), 'finanzas-e2e', 'data.json');

export default defineConfig({
  testDir: './e2e',
  // All tests share one data file, so they run one after the other.
  workers: 1,
  fullyParallel: false,
  retries: 0,
  timeout: 30_000,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    locale: 'es-AR',
    timezoneId: 'America/Argentina/Buenos_Aires',
    trace: 'off',
  },
  projects: [
    { name: 'compu', use: { ...devices['Desktop Chrome'], viewport: { width: 1300, height: 900 } } },
    { name: 'celular', use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true } },
  ],
  webServer: {
    command: 'node --experimental-strip-types server.ts',
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: { PORT: String(PORT), FINANZAS_DATA_FILE: E2E_DATA_FILE, DISABLE_HMR: 'true' },
  },
});
