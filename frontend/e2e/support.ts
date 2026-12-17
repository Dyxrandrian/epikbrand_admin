import {
  expect,
  request,
  test as base,
  type APIRequestContext,
  type BrowserContext,
  type Page,
} from '@playwright/test';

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
 * La connexion est limitée à 10 par minute et par IP (comme en production). Les parcours ne se
 * reconnectent donc pas à chaque test : ils reprennent la session du test précédent.
 */
type Cookies = Awaited<ReturnType<BrowserContext['cookies']>>;
let lastSession: Cookies | null = null;

/** POST /auth/login, en attendant le délai demandé sur un 429. */
async function login(api: APIRequestContext, account: { email: string; password: string }) {
  for (let attempt = 0; ; attempt += 1) {
    const response = await api.post('/api/v1/auth/login', {
      data: { email: account.email, password: account.password },
    });
    if (response.ok()) return response;
    if (response.status() !== 429 || attempt === 2) {
      throw new Error(
        `Connexion de ${account.email} refusée : ${response.status()} ${await response.text()}`,
      );
    }
    const wait = Number(response.headers()['retry-after'] ?? 30);
    await new Promise((resolve) => setTimeout(resolve, Math.min(wait, 60) * 1000));
  }
}

const isSignedIn = (page: Page) =>
  page
    .getByRole('navigation', { name: 'Navigation principale' })
    .waitFor({ timeout: 10_000 })
    .then(() => true)
    .catch(() => false);

/**
 * Session de l'administrateur dans le navigateur. On reprend le cookie de rafraîchissement laissé
 * par le test précédent : c'est toujours le plus récent (il tourne à chaque usage), donc pas de
 * rejeu. À défaut (premier test, session expirée), connexion par l'API.
 */
export async function signIn(page: Page) {
  if (lastSession) {
    await page.context().addCookies(lastSession);
    await page.goto('/');
    if (await isSignedIn(page)) return;
    await page.context().clearCookies();
  }
  await page.goto('/login');
  await login(page.request, ADMIN);
  await page.goto('/');
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
}

export const test = base.extend<{ signedIn: Page }>({
  signedIn: async ({ page }, use) => {
    await signIn(page);
    await use(page);
    // Cookie le plus récent, pour le test suivant (les parcours tournent un par un).
    lastSession = await page.context().cookies();
  },
});

export { expect };

/** Jetons d'accès déjà obtenus, par compte (valables 15 minutes, sans état côté serveur). */
const accessTokens = new Map<string, string>();

/**
 * Client API au nom d'une personne (ex. le collaborateur qui pose un congé), pour préparer une
 * situation que le test vérifie ensuite dans l'interface.
 */
export async function apiAs(
  account: { email: string; password: string },
  baseURL: string,
): Promise<{ api: APIRequestContext; dispose: () => Promise<void> }> {
  let token = accessTokens.get(account.email);
  if (!token) {
    const loginContext = await request.newContext({ baseURL });
    const response = await login(loginContext, account);
    token = ((await response.json()) as { data: { access_token: string } }).data.access_token;
    await loginContext.dispose();
    accessTokens.set(account.email, token);
  }
  const api = await request.newContext({
    baseURL: `${baseURL}/api/v1/`,
    extraHTTPHeaders: { Authorization: `Bearer ${token}` },
  });
  return { api, dispose: () => api.dispose() };
}

/** Valeur unique et repérable, pour retrouver ce que le test a créé. */
export const unique = (label: string) => `${label} ${Date.now().toString(36)}`;
