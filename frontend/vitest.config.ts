import { fileURLToPath, URL } from 'node:url';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

/**
 * Tests unitaires et de composants (R37, F22) : jsdom, API simulée par MSW, simulations vérifiées
 * contre ../backend/docs/openapi.yaml. Les parcours de bout en bout sont dans e2e/ (Playwright).
 */
export default defineConfig({
  plugins: [react()],
  resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
  test: {
    environment: 'jsdom',
    // Origine de la page : en mode test (DEV), l'API est appelée sur la même origine, comme via le proxy.
    environmentOptions: { jsdom: { url: 'http://localhost:5173/' } },
    env: { VITE_API_URL: 'http://localhost:3000/api/v1' },
    include: ['src/**/*.test.{ts,tsx}'],
    setupFiles: ['./src/testing/setup.ts'],
    css: false,
    // Node 26 expose un localStorage expérimental qui masquerait celui de jsdom.
    execArgv: ['--no-experimental-webstorage'],
    restoreMocks: true,
    coverage: {
      provider: 'v8',
      include: ['src/**/*.{ts,tsx}'],
      exclude: [
        'src/**/*.test.{ts,tsx}',
        'src/testing/**',
        'src/api/schema.d.ts',
        'src/components/ui/**',
      ],
    },
  },
});
