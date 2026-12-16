import type { ViewConfig, ViewResource } from './shortcuts-api';

/**
 * Passage entre l'URL d'une liste (R21) et la configuration d'une vue enregistrée.
 * Seuls les filtres que la liste accepte côté serveur sont enregistrés (le serveur refuse les autres) ;
 * quelques onglets de l'interface correspondent à un filtre de l'API.
 */

type Search = Record<string, unknown>;

/** Paramètres de l'URL qui ne décrivent pas une vue (pagination, recherche gérée à part). */
const NOT_SAVED = new Set(['page']);

interface TabAdapter {
  /** Onglet de l'URL → filtres de l'API. */
  toFilters: (tab: unknown) => Search;
  /** Filtres de l'API → onglet (et filtres consommés). */
  fromFilters: (filters: Search) => { tab?: string; consumed: string[] };
}

const TAB_ADAPTERS: Partial<Record<ViewResource, TabAdapter>> = {
  invoices: {
    toFilters: (tab) =>
      tab === 'all' ? {} : { type: typeof tab === 'string' && tab ? tab : 'invoice' },
    fromFilters: (filters) =>
      typeof filters.type === 'string'
        ? { tab: filters.type, consumed: ['type'] }
        : { tab: 'all', consumed: [] },
  },
  expenses: {
    toFilters: (tab) =>
      tab === 'to_validate'
        ? { awaiting_validation: true }
        : tab === 'recurring'
          ? { recurring: true }
          : {},
    fromFilters: (filters) =>
      filters.awaiting_validation === true
        ? { tab: 'to_validate', consumed: ['awaiting_validation'] }
        : filters.recurring === true
          ? { tab: 'recurring', consumed: ['recurring'] }
          : { tab: undefined, consumed: [] },
  },
};

const isSet = (value: unknown) => value !== undefined && value !== null && value !== '';

/** URL de la liste → configuration de vue. */
export function searchToConfig(
  resource: ViewResource,
  search: Search,
  allowedFilters: readonly string[],
): ViewConfig {
  const filters: Search = {};
  for (const [key, value] of Object.entries(search)) {
    if (allowedFilters.includes(key) && isSet(value)) filters[key] = value;
  }
  const adapter = TAB_ADAPTERS[resource];
  if (adapter) Object.assign(filters, adapter.toFilters(search.tab));
  const config: ViewConfig = { filters };
  if (typeof search.sort === 'string' && search.sort) config.sort = search.sort;
  if (typeof search.per_page === 'number') config.per_page = search.per_page;
  return config;
}

/**
 * Configuration de vue → URL de la liste. Les réglages d'affichage propres à l'écran
 * (vue Kanban, onglet Structure…) sont conservés.
 */
export function configToSearch(
  resource: ViewResource,
  config: ViewConfig,
  current: Search,
  allowedFilters: readonly string[],
): Search {
  const next: Search = {};
  const adapter = TAB_ADAPTERS[resource];
  for (const [key, value] of Object.entries(current)) {
    if (allowedFilters.includes(key) || NOT_SAVED.has(key)) continue;
    if (key === 'sort' || key === 'per_page' || (adapter && key === 'tab')) continue;
    next[key] = value;
  }
  const filters = { ...config.filters };
  if (adapter) {
    const { tab, consumed } = adapter.fromFilters(filters);
    for (const key of consumed) delete filters[key];
    if (tab) next.tab = tab;
  }
  Object.assign(next, filters);
  if (config.sort) next.sort = config.sort;
  if (config.per_page) next.per_page = config.per_page;
  return next;
}

/** Aucun filtre ni tri dans l'URL : la vue par défaut peut s'appliquer. */
export function isPristine(search: Search, allowedFilters: readonly string[]): boolean {
  return Object.entries(search).every(
    ([key, value]) => !isSet(value) || !(allowedFilters.includes(key) || key === 'sort'),
  );
}

/** Même vue : mêmes filtres, même tri, même taille de page. */
export function sameConfig(a: ViewConfig, b: ViewConfig): boolean {
  const norm = (config: ViewConfig) =>
    JSON.stringify([
      Object.entries(config.filters ?? {})
        .filter(([, value]) => isSet(value))
        .sort(([x], [y]) => x.localeCompare(y)),
      config.sort ?? '',
      config.per_page ?? 0,
    ]);
  return norm(a) === norm(b);
}
