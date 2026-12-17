import { expect, request, test as base, type APIRequestContext, type Page } from '@playwright/test';

/** Compte créé par backend/scripts/e2e-seed.ts (base de test, recréé à chaque passage). */
export const ADMIN = {
  email: process.env.E2E_EMAIL ?? 'e2e.admin@tupleo.test',
  password: process.env.E2E_PASSWORD ?? 'E2e-Tupleo-2026!',
  name: 'Admin E2E',
};

export const COLLABORATOR = {
  email: process.env.E2E_COLLAB_EMAIL ?? 'e2e.collab@tupleo.test',
  password: ADMIN.password,
  name: 'Collab E2E',
};

/**
 * Ouvre une session par l'API, dans le navigateur (le cookie httpOnly est posé sur la page).
 * Une session neuve par test : le jeton de rafraîchissement tourne à chaque usage, le réutiliser
 * d'un test à l'autre serait vu comme un rejeu. La connexion est limitée à 10 par minute et par
 * IP : sur un 429, on attend le délai demandé.
 */
export async function signIn(page: Page) {
  await page.goto('/login');
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const response = await page.request.post('/api/v1/auth/login', {
      data: { email: ADMIN.email, password: ADMIN.password },
    });
    if (response.ok()) break;
    if (response.status() !== 429 || attempt === 2) {
      throw new Error(`Connexion E2E refusée : ${response.status()} ${await response.text()}`);
    }
    const wait = Number(response.headers()['retry-after'] ?? 30);
    await page.waitForTimeout(Math.min(wait, 60) * 1000);
  }
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: /menu principal|navigation/i })).toBeVisible();
}

export const test = base.extend<{ signedIn: Page }>({
  signedIn: async ({ page }, use) => {
    await signIn(page);
    await use(page);
  },
});

export { expect };

/**
 * Client API au nom d'une autre personne (ex. le collaborateur qui pose un congé), pour préparer
 * une situation que le test vérifie ensuite dans l'interface.
 */
export async function apiAs(
  account: { email: string; password: string },
  baseURL: string,
): Promise<{ api: APIRequestContext; dispose: () => Promise<void> }> {
  const login = await request.newContext({ baseURL });
  const response = await login.post('/api/v1/auth/login', {
    data: { email: account.email, password: account.password },
  });
  if (!response.ok()) throw new Error(`Connexion de ${account.email} : ${response.status()}`);
  const { data } = (await response.json()) as { data: { access_token: string } };
  await login.dispose();
  const api = await request.newContext({
    baseURL: `${baseURL}/api/v1/`,
    extraHTTPHeaders: { Authorization: `Bearer ${data.access_token}` },
  });
  return { api, dispose: () => api.dispose() };
}

/** Valeur unique et repérable, pour retrouver ce que le test a créé. */
export const unique = (label: string) => `${label} ${Date.now().toString(36)}`;
