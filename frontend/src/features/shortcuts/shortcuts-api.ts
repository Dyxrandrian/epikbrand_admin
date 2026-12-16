import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import {
  searchItemSchema,
  searchSchema,
  favoriteSchema,
  favoritesSchema,
  dashboardFavoriteSchema,
  recentViewSchema,
  resumeSchema,
  quickActionSchema,
  quickActionsSchema,
  viewConfigSchema,
  savedViewSchema,
  viewResourceSchema,
  FAVORITE_TYPES as SCHEMA_FAVORITE_TYPES,
} from './shortcuts-schemas';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';

type Schemas = components['schemas'];

/** Clés de cache (R20). */
export const shortcutKeys = {
  all: ['shortcuts'] as const,
  search: (q: string) => [...shortcutKeys.all, 'search', q] as const,
  favorites: () => [...shortcutKeys.all, 'favorites'] as const,
  favoriteDashboards: () => [...shortcutKeys.all, 'favorites', 'dashboards'] as const,
  recent: () => [...shortcutKeys.all, 'recent'] as const,
  recentViews: () => [...shortcutKeys.recent(), 'views'] as const,
  resume: () => [...shortcutKeys.recent(), 'resume'] as const,
  quickActions: (context: QuickActionContext | null) =>
    [...shortcutKeys.all, 'quick-actions', context?.type ?? null, context?.id ?? null] as const,
  views: () => [...shortcutKeys.all, 'views'] as const,
  viewList: (resource: ViewResource) => [...shortcutKeys.views(), 'list', resource] as const,
  viewResources: () => [...shortcutKeys.views(), 'resources'] as const,
  keys: () => [...shortcutKeys.all, 'keys'] as const,
};

/* ---------------------------------------------------------------- Recherche */

export const SEARCH_TYPES = [
  'client',
  'project',
  'task',
  'invoice',
  'expense',
  'article',
  'user',
  'file',
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export type SearchResult = z.infer<typeof searchSchema>;
export type SearchItem = z.infer<typeof searchItemSchema>;

/** Au moins deux caractères : en deçà, la palette montre favoris et récents. */
export const SEARCH_MIN_LENGTH = 2;

export function useGlobalSearch(q: string) {
  const query = q.trim();
  return useQuery({
    queryKey: shortcutKeys.search(query),
    queryFn: async ({ signal }) =>
      searchSchema.parse(
        unwrap(await api.GET('/search', { params: { query: { q: query, limit: 5 } }, signal })),
      ),
    enabled: query.length >= SEARCH_MIN_LENGTH,
    placeholderData: keepPreviousData,
    staleTime: 30_000,
  });
}

/* ---------------------------------------------------------------- Liens */

/**
 * Lien du serveur → chemin de l'application. Les objets sans fiche ici (personne, fichier)
 * mènent à la liste correspondante.
 */
export function appPath(link: string): string {
  if (link.startsWith('/users/')) return '/users/directory';
  if (link.startsWith('/files/')) return '/files';
  return link;
}

/* ---------------------------------------------------------------- Favoris */

export const FAVORITE_TYPES =
  SCHEMA_FAVORITE_TYPES satisfies readonly Schemas['FavoriteRefDto']['entity_type'][];
export type FavoriteType = (typeof FAVORITE_TYPES)[number];

export type Favorite = z.infer<typeof favoriteSchema>;

export function useFavorites() {
  return useQuery({
    queryKey: shortcutKeys.favorites(),
    queryFn: async () => favoritesSchema.parse(unwrap(await api.GET('/favorites'))).items,
    staleTime: 60_000,
  });
}

/** Épinglé ? Lu dans la liste des favoris (déjà en cache pour la barre latérale). */
export function useIsFavorite(type: FavoriteType, id: string): boolean {
  const { data } = useFavorites();
  return data?.some((f) => f.entity_type === type && f.entity_id === id) ?? false;
}

export function useToggleFavorite() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({
      type,
      id,
      pinned,
    }: {
      type: FavoriteType;
      id: string;
      pinned: boolean;
    }) => {
      if (pinned) {
        unwrapVoid(
          await api.DELETE('/favorites/{entityType}/{entityId}', {
            params: { path: { entityType: type, entityId: id } },
          }),
        );
      } else {
        unwrap(await api.POST('/favorites', { body: { entity_type: type, entity_id: id } }));
      }
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.favorites() }),
  });
}

export function useReorderFavorites() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (items: Favorite[]) =>
      favoritesSchema.parse(
        unwrap(
          await api.PUT('/favorites/order', {
            body: {
              items: items.map((f) => ({ entity_type: f.entity_type, entity_id: f.entity_id })),
            },
          }),
        ),
      ).items,
    // Ordre affiché tout de suite ; la réponse du serveur fait foi.
    onMutate: (items) => queryClient.setQueryData(shortcutKeys.favorites(), items),
    onSuccess: (items) => queryClient.setQueryData(shortcutKeys.favorites(), items),
    onError: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.favorites() }),
  });
}

/** Identifiants fixes des tableaux de bord épinglables (selon le rôle). */
export function useFavoriteDashboards() {
  return useQuery({
    queryKey: shortcutKeys.favoriteDashboards(),
    queryFn: async () =>
      dashboardFavoriteSchema.parse(unwrap(await api.GET('/favorites/dashboards'))),
    staleTime: 10 * 60_000,
  });
}

/* ---------------------------------------------------------------- Récents */

export type RecentView = z.infer<typeof recentViewSchema>;
export type ResumeItem = z.infer<typeof resumeSchema>;

export function useRecentViews(enabled = true) {
  return useQuery({
    queryKey: shortcutKeys.recentViews(),
    queryFn: async () =>
      z
        .array(recentViewSchema)
        .parse(unwrap(await api.GET('/recent/views', { params: { query: { limit: 8 } } }))),
    enabled,
    staleTime: 15_000,
  });
}

/** « Reprendre là où j'en étais » : 5 derniers objets consultés ou modifiés. */
export function useResume(enabled = true) {
  return useQuery({
    queryKey: shortcutKeys.resume(),
    queryFn: async () => z.array(resumeSchema).parse(unwrap(await api.GET('/recent/resume'))),
    enabled,
    staleTime: 15_000,
  });
}

export function useClearRecent() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrapVoid(await api.DELETE('/recent/views')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.recent() }),
  });
}

/* ---------------------------------------------------------------- Actions rapides */

export interface QuickActionContext {
  type: 'project' | 'client' | 'task';
  id: string;
}

export type QuickAction = z.infer<typeof quickActionSchema>;

export function useQuickActions(context: QuickActionContext | null, enabled: boolean) {
  return useQuery({
    queryKey: shortcutKeys.quickActions(context),
    queryFn: async () =>
      quickActionsSchema.parse(
        unwrap(
          await api.GET('/quick-actions', {
            params: {
              query: context ? { context_type: context.type, context_id: context.id } : {},
            },
          }),
        ),
      ).actions,
    enabled,
    staleTime: 5 * 60_000,
  });
}

/* ---------------------------------------------------------------- Vues enregistrées */

export const VIEW_RESOURCES = [
  'tasks',
  'projects',
  'clients',
  'invoices',
  'expenses',
  'articles',
] as const satisfies readonly Schemas['CreateSavedViewDto']['resource'][];
export type ViewResource = (typeof VIEW_RESOURCES)[number];

export type ViewConfig = z.infer<typeof viewConfigSchema>;

export type SavedView = z.infer<typeof savedViewSchema>;

export function useSavedViews(resource: ViewResource) {
  return useQuery({
    queryKey: shortcutKeys.viewList(resource),
    queryFn: async () =>
      z
        .array(savedViewSchema)
        .parse(
          unwrapPage(await api.GET('/saved-views', { params: { query: { resource } } })).items,
        ),
    staleTime: 60_000,
  });
}

/** Filtres que chaque liste accepte dans une vue (le serveur refuse le reste). */
export function useViewResources() {
  return useQuery({
    queryKey: shortcutKeys.viewResources(),
    queryFn: async () => viewResourceSchema.parse(unwrap(await api.GET('/saved-views/resources'))),
    staleTime: 60 * 60_000,
  });
}

export interface ViewInput {
  name: string;
  config: ViewConfig;
  is_shared: boolean;
  is_default: boolean;
}

export function useCreateView(resource: ViewResource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (input: ViewInput) =>
      savedViewSchema.parse(
        unwrap(await api.POST('/saved-views', { body: { resource, ...input } })),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.viewList(resource) }),
  });
}

export function useUpdateView(resource: ViewResource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, ...body }: Partial<ViewInput> & { id: string }) =>
      savedViewSchema.parse(
        unwrap(await api.PATCH('/saved-views/{id}', { params: { path: { id } }, body })),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.viewList(resource) }),
  });
}

export function useDeleteView(resource: ViewResource) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/saved-views/{id}', { params: { path: { id } } })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: shortcutKeys.viewList(resource) }),
  });
}

/* ---------------------------------------------------------------- Raccourcis clavier */

export interface Shortcut {
  action: string;
  label: string;
  /** Format du serveur : `mod+k`, `g t` (séquence), `?`. */
  keys: string;
  defaultKeys: string;
  isCustom: boolean;
}

function toShortcuts(entries: Schemas['ShortcutEntry'][]): Shortcut[] {
  return entries.flatMap((entry) =>
    entry.action && entry.keys
      ? [
          {
            action: entry.action,
            label: entry.label ?? entry.action,
            keys: entry.keys,
            defaultKeys: entry.default_keys ?? entry.keys,
            isCustom: entry.is_custom ?? false,
          },
        ]
      : [],
  );
}

/** Raccourcis de la personne connectée : valeurs par défaut du serveur et personnalisations. */
export function useShortcuts() {
  return useQuery({
    queryKey: shortcutKeys.keys(),
    queryFn: async () => toShortcuts(unwrapPage(await api.GET('/me/shortcuts')).items),
    staleTime: 10 * 60_000,
  });
}

/** `keys: null` remet l'action à sa valeur par défaut. Conflit : 422 SHORTCUT_CONFLICT. */
export function useUpdateShortcut() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ action, keys }: { action: string; keys: string | null }) =>
      toShortcuts(
        unwrapPage(await api.PUT('/me/shortcuts', { body: { shortcuts: { [action]: keys } } }))
          .items,
      ),
    onSuccess: (items) => queryClient.setQueryData(shortcutKeys.keys(), items),
  });
}

export function useResetShortcuts() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => toShortcuts(unwrapPage(await api.DELETE('/me/shortcuts')).items),
    onSuccess: (items) => queryClient.setQueryData(shortcutKeys.keys(), items),
  });
}
