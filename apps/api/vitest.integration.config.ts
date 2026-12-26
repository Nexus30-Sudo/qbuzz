import { defineConfig } from 'vitest/config';
import { swcPlugin } from './vitest.config.js';

export default defineConfig({
  plugins: [swcPlugin],
  test: {
    include: ['test/**/*.int.test.ts'],
    environment: 'node',
    globalSetup: ['test/global-setup.ts'],
    testTimeout: 30_000,
    hookTimeout: 60_000,
    // Each file gets its own cloned database, so files can run in parallel.
    pool: 'forks',
  },
});
