import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './e2e',
  use: {
    baseURL: 'http://127.0.0.1:4180',
    reducedMotion: 'reduce',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run build && node e2e/server.mjs',
    url: 'http://127.0.0.1:4180/login',
    timeout: 120000,
    env: {
      PLAYWRIGHT_BUILD: '1',
      HOST: '127.0.0.1',
      PORT: '4180',
      ORIGIN: 'http://127.0.0.1:4180',
      VITE_SUPABASE_URL: 'http://127.0.0.1:4181',
      VITE_SUPABASE_ANON_KEY: 'local-fixture',
      SUPABASE_SERVICE_ROLE_KEY: '',
    },
  },
});
