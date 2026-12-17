import type { ReactElement, ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  Outlet,
  RouterProvider,
  type AnyRoute,
} from '@tanstack/react-router';
import { act, render } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { queryClient } from '@/api/query-client';
import { TooltipProvider } from '@/components/ui/tooltip';
import { ThemeProvider } from '@/theme/theme-provider';

function Providers({ children }: { children: ReactNode }) {
  return (
    <ThemeProvider>
      <QueryClientProvider client={queryClient}>
        <TooltipProvider delayDuration={0}>{children}</TooltipProvider>
      </QueryClientProvider>
    </ThemeProvider>
  );
}

/** Affiche un composant avec les mêmes fournisseurs que l'application (cache, thème, infobulles). */
export function renderWithProviders(ui: ReactElement) {
  return { user: userEvent.setup(), ...render(ui, { wrapper: Providers }) };
}

/**
 * Affiche un composant dans un routeur en mémoire : les liens fonctionnent et l'on peut lire
 * l'adresse courante. `routes` ajoute des pages de destination (ex. « / » après connexion).
 */
export async function renderWithRouter(
  ui: ReactElement,
  options: {
    path?: string;
    at?: string;
    /** Identifiant de route attendu par le composant (getRouteApi), sous une mise en page sans chemin. */
    layoutId?: string;
    routes?: Record<string, ReactElement>;
  } = {},
) {
  const { path = '/', at = path, layoutId, routes = {} } = options;
  const rootRoute = createRootRoute({ component: () => <Outlet /> });
  const parent: AnyRoute = layoutId
    ? createRoute({ getParentRoute: () => rootRoute, id: layoutId, component: () => <Outlet /> })
    : rootRoute;
  const pageRoute = createRoute({
    getParentRoute: () => parent,
    path,
    component: () => ui,
    validateSearch: (search: Record<string, unknown>) => search,
  });
  const extra = Object.entries(routes)
    .filter(([to]) => to !== path)
    .map(([to, element]) =>
      createRoute({ getParentRoute: () => rootRoute, path: to, component: () => element }),
    );
  const tree = layoutId
    ? rootRoute.addChildren([parent.addChildren([pageRoute]), ...extra])
    : rootRoute.addChildren([pageRoute, ...extra]);
  const router = createRouter({
    routeTree: tree,
    history: createMemoryHistory({ initialEntries: [at] }),
  });
  const result = renderWithProviders(<RouterProvider router={router as never} />);
  await act(async () => {
    await router.load();
  });
  return { ...result, router };
}
