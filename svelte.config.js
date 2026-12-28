import adapter from '@sveltejs/adapter-node';
import { vitePreprocess } from '@sveltejs/vite-plugin-svelte';

/** @type {import('@sveltejs/kit').Config} */
const config = {
  preprocess: vitePreprocess(),
  kit: {
    adapter: adapter({ out: process.env.PLAYWRIGHT_BUILD === '1' ? 'build-e2e' : 'build' }),
  },
};

export default config;
