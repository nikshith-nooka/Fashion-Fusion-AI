import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    include: ['test/**/*.test.ts'],
    globalSetup: ['test/global-setup.ts'],
    fileParallelism: false, // one Redis database and one MongoDB for every file
    testTimeout: 30_000,
    hookTimeout: 120_000, // the first run downloads a MongoDB binary
  },
});
