import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vitest/config';

const path = (relative: string) => fileURLToPath(new URL(relative, import.meta.url));

// Kept apart from vite.config.ts: these tests cover server code and SQL only, so
// they skip the SvelteKit and Paraglide plugins (Paraglide fetches from a CDN).
export default defineConfig({
  resolve: {
    alias: {
      $lib: path('./src/lib'),
      '$app/environment': path('./tests/stubs/environment.ts'),
    },
  },
  test: {
    include: ['tests/**/*.test.ts'],
    env: {
      VITE_SUPABASE_URL: 'http://supabase.test',
      VITE_SUPABASE_ANON_KEY: 'anon-key',
    },
    restoreMocks: true,
    unstubGlobals: true,
    // Replaying every migration takes a few seconds on a slow CI machine.
    hookTimeout: 60_000,
  },
});
