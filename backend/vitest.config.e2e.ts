import { defineConfig } from 'vitest/config';

/**
 * Tests d'API : l'application complète (AppModule) contre la base de TEST (voir
 * scripts/e2e-env.ts), avec de vraies requêtes HTTP. Les fichiers partagent la base : un à la fois.
 */
export default defineConfig({
  resolve: { tsconfigPaths: true },
  test: {
    globals: true,
    root: './',
    include: ['test/**/*.e2e-spec.ts'],
    setupFiles: ['./test/api/env.ts'],
    fileParallelism: false,
    testTimeout: 30_000,
    hookTimeout: 60_000,
  },
});
