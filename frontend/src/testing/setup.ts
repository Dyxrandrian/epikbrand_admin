import '@testing-library/jest-dom/vitest';
import '@/i18n';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, expect } from 'vitest';
import { queryClient } from '@/api/query-client';
import { useConnectivity } from '@/api/connectivity';
import { useAuthStore } from '@/features/auth/auth-store';
import { server } from './msw/server';

/* ---------- Ce que jsdom ne fournit pas ---------- */
if (!window.matchMedia) {
  window.matchMedia = (query: string) =>
    ({
      matches: false,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    }) as MediaQueryList;
}
globalThis.ResizeObserver ??= class {
  observe() {}
  unobserve() {}
  disconnect() {}
};
window.scrollTo = () => {}; // restauration du défilement du routeur
// Absents de jsdom, utilisés par Radix (listes, menus).
Element.prototype.scrollIntoView = () => {};
Element.prototype.hasPointerCapture = () => false;
Element.prototype.releasePointerCapture = () => {};

/* ---------- API simulée ---------- */
/**
 * Toute requête sans simulation fait échouer le test : on ne laisse pas l'application parler
 * à un vrai serveur, et un appel inattendu est un comportement à expliquer.
 */
const unhandled: string[] = [];
let allowUnhandled = false;

/** Pour un test qui quitte l'écran testé (la page suivante charge des données hors sujet). */
export function tolerateUnhandledRequests(): void {
  allowUnhandled = true;
}

beforeAll(() => {
  server.listen({
    onUnhandledRequest: (request) => {
      if (new URL(request.url).pathname.startsWith('/api/')) {
        unhandled.push(`${request.method} ${new URL(request.url).pathname}`);
      }
    },
  });
  // Pas de relance automatique en test : une erreur s'affiche tout de suite.
  queryClient.setDefaultOptions({ queries: { retry: false, staleTime: 0, gcTime: Infinity } });
});

afterEach(() => {
  cleanup();
  server.resetHandlers();
  queryClient.clear();
  useAuthStore.getState().reset();
  useConnectivity.setState({ status: 'online', restored: false, checking: false });
  localStorage.clear();
  const leaked = unhandled.splice(0);
  const tolerated = allowUnhandled;
  allowUnhandled = false;
  if (!tolerated) {
    expect(leaked, 'Requêtes API sans simulation (ajoutez un mock())').toEqual([]);
  }
});

afterAll(() => server.close());
