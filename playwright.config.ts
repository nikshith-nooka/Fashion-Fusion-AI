// End-to-end journeys (e2e/) against the production build (vite preview, so the service worker runs) and the built API.
// Needs MongoDB, Redis and Mailpit: `docker compose -f docker-compose.dev.yml up -d`, then `npm run build`,
// `npm --prefix server run build` and `npm run e2e`. Ports and URLs can be moved with the E2E_* variables below.
import os from 'node:os';
import path from 'node:path';
import { defineConfig, devices } from '@playwright/test';

const PORT = Number(process.env.E2E_PORT ?? 5195);
const API_PORT = Number(process.env.E2E_API_PORT ?? 4195);
const BASE_URL = `http://localhost:${PORT}`;
const CI = !!process.env.CI;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: true,
  forbidOnly: CI,
  retries: 0, // a journey that only passes on a retry is a bug to fix, not to hide
  workers: CI ? 2 : 3,
  timeout: 90_000, // the first wardrobe photo loads the on-device model
  expect: { timeout: 15_000 },
  reporter: CI ? [['list'], ['html', { open: 'never' }]] : [['list']],
  use: { baseURL: BASE_URL, trace: 'retain-on-failure', screenshot: 'only-on-failure' },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } },
    // Journeys whose layout changes on a phone (tab bar, drawers) also run here; they are tagged @mobile.
    { name: 'mobile', use: { ...devices['Pixel 7'] }, grep: /@mobile/ },
  ],
  webServer: [
    {
      command: 'node server/dist/index.js',
      url: `http://localhost:${API_PORT}/api/health`,
      reuseExistingServer: !CI,
      env: {
        NODE_ENV: 'production',
        PORT: String(API_PORT),
        HOST: '127.0.0.1',
        LOG_LEVEL: 'warn',
        APP_ORIGIN: BASE_URL,
        COOKIE_SECURE: 'false', // plain http on localhost
        TRUST_PROXY: 'true', // each test sends its own X-Forwarded-For, so per-IP rate limits count per test (e2e/fixtures.ts)
        MONGO_URL: process.env.E2E_MONGO_URL ?? 'mongodb://localhost:27017/ff_e2e',
        REDIS_URL: process.env.E2E_REDIS_URL ?? 'redis://localhost:6379',
        SMTP_HOST: 'localhost',
        SMTP_PORT: process.env.E2E_SMTP_PORT ?? '1025',
        UPLOAD_DIR: path.join(os.tmpdir(), 'ff-e2e-uploads'),
        GEMINI_API_KEY: '', // no cloud AI: FusionBot answers on the device
      },
    },
    {
      command: `npx vite preview --port ${PORT} --strictPort`,
      url: BASE_URL,
      reuseExistingServer: !CI,
      env: { API_PROXY: `http://127.0.0.1:${API_PORT}` },
    },
  ],
});
