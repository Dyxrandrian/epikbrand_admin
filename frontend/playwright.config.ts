import { defineConfig, devices } from '@playwright/test';

/**
 * Parcours de bout en bout (R39) : connexion, facture (création, émission, paiement), dépense avec
 * justificatif, congé, import. Ils tournent contre la vraie API, lancée sur la base de TEST
 * (backend : npm run e2e:serve), et une entreprise remise à zéro à chaque passage (npm run e2e:seed).
 */
const API_PORT = Number(process.env.E2E_API_PORT ?? 3100);
const APP_PORT = Number(process.env.E2E_APP_PORT ?? 5174);
const CI = !!process.env.CI;

export default defineConfig({
  testDir: './e2e',
  // Les parcours partagent une entreprise et la limite de connexion par IP : un seul à la fois.
  workers: 1,
  fullyParallel: false,
  forbidOnly: CI,
  retries: CI ? 1 : 0,
  timeout: 60_000,
  expect: { timeout: 10_000 },
  reporter: CI ? [['github'], ['html', { open: 'never' }]] : [['list']],
  globalSetup: './e2e/global-setup.ts',
  use: {
    baseURL: `http://localhost:${APP_PORT}`,
    locale: 'fr-FR',
    timezoneId: 'Indian/Antananarivo',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'chromium',
      // En local, le Chrome installé suffit (pas de téléchargement) ; en CI, celui de Playwright.
      use: { ...devices['Desktop Chrome'], ...(CI ? {} : { channel: 'chrome' }) },
    },
  ],
  webServer: [
    {
      command: 'npm --prefix ../backend run e2e:serve',
      url: `http://localhost:${API_PORT}/api/v1/health`,
      reuseExistingServer: !CI,
      timeout: 180_000,
      stdout: 'ignore',
    },
    {
      command: `npx vite --port ${APP_PORT} --strictPort`,
      url: `http://localhost:${APP_PORT}`,
      reuseExistingServer: !CI,
      env: { VITE_API_URL: `http://localhost:${API_PORT}/api/v1` },
      timeout: 120_000,
    },
  ],
});
