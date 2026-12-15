import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { OperationKey } from '@/api/permissions';
import { unwrap, unwrapPage, unwrapVoid, type Page } from '@/api/unwrap';

/** Les six listes de configuration de l'entreprise, dans l'ordre des onglets. */
export const CONFIG_LISTS = [
  'labels',
  'expense-categories',
  'leave-types',
  'article-categories',
  'article-sections',
  'structure-element-types',
] as const;
export type ConfigListKey = (typeof CONFIG_LISTS)[number];

/** Élément commun aux six listes ; chaque liste n'a qu'une partie des champs facultatifs. */
export interface ConfigItem {
  id?: string;
  name?: string;
  slug?: string;
  color?: string | null;
  description?: string | null;
  /** Nombre décimal renvoyé sous forme de chaîne par le serveur. */
  default_annual_days?: string | number | null;
}

export interface ConfigItemInput {
  name: string;
  color?: string;
  description?: string | null;
  default_annual_days?: number | null;
}

export interface ConfigListQuery {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
}

/** Champ propre à la liste, en plus du nom. */
export type ConfigExtra = 'color' | 'description' | 'days' | 'slug';

interface ConfigListDefinition {
  extra: ConfigExtra;
  /** La suppression d'un élément utilisé peut déplacer ses objets vers un autre (`reassign_to`). */
  reassign: boolean;
  /** Opération qui ouvre la gestion (création, modification, suppression) : admin et manager (R17). */
  manage: OperationKey;
}

export const CONFIG_LIST_DEFINITIONS: Record<ConfigListKey, ConfigListDefinition> = {
  labels: { extra: 'color', reassign: true, manage: 'POST /labels' },
  'expense-categories': {
    extra: 'description',
    reassign: true,
    manage: 'POST /expense-categories',
  },
  'leave-types': { extra: 'days', reassign: false, manage: 'POST /leave-types' },
  'article-categories': { extra: 'slug', reassign: true, manage: 'POST /article-categories' },
  'article-sections': { extra: 'slug', reassign: true, manage: 'POST /article-sections' },
  'structure-element-types': {
    extra: 'slug',
    reassign: true,
    manage: 'POST /structure-element-types',
  },
};

interface ConfigEndpoints {
  list: (query: ConfigListQuery) => Promise<Page<ConfigItem>>;
  create: (input: ConfigItemInput) => Promise<ConfigItem>;
  update: (id: string, input: ConfigItemInput) => Promise<ConfigItem>;
  remove: (id: string, reassignTo?: string) => Promise<void>;
}

const path = (id: string) => ({ path: { id } });

/** Un appel typé par liste : chaque corps ne contient que les champs de son DTO (R5). */
const ENDPOINTS: Record<ConfigListKey, ConfigEndpoints> = {
  labels: {
    list: async (query) => unwrapPage(await api.GET('/labels', { params: { query } })),
    create: async ({ name, color }) => unwrap(await api.POST('/labels', { body: { name, color } })),
    update: async (id, { name, color }) =>
      unwrap(await api.PATCH('/labels/{id}', { params: path(id), body: { name, color } })),
    remove: async (id, reassign_to) =>
      unwrapVoid(
        await api.DELETE('/labels/{id}', { params: { ...path(id), query: { reassign_to } } }),
      ),
  },
  'expense-categories': {
    list: async (query) => unwrapPage(await api.GET('/expense-categories', { params: { query } })),
    create: async ({ name, description }) =>
      unwrap(await api.POST('/expense-categories', { body: { name, description } })),
    update: async (id, { name, description }) =>
      unwrap(
        await api.PATCH('/expense-categories/{id}', {
          params: path(id),
          body: { name, description },
        }),
      ),
    remove: async (id, reassign_to) =>
      unwrapVoid(
        await api.DELETE('/expense-categories/{id}', {
          params: { ...path(id), query: { reassign_to } },
        }),
      ),
  },
  'leave-types': {
    list: async (query) => unwrapPage(await api.GET('/leave-types', { params: { query } })),
    create: async ({ name, default_annual_days }) =>
      unwrap(await api.POST('/leave-types', { body: { name, default_annual_days } })),
    update: async (id, { name, default_annual_days }) =>
      unwrap(
        await api.PATCH('/leave-types/{id}', {
          params: path(id),
          body: { name, default_annual_days },
        }),
      ),
    remove: async (id) => unwrapVoid(await api.DELETE('/leave-types/{id}', { params: path(id) })),
  },
  'article-categories': {
    list: async (query) => unwrapPage(await api.GET('/article-categories', { params: { query } })),
    create: async ({ name }) => unwrap(await api.POST('/article-categories', { body: { name } })),
    update: async (id, { name }) =>
      unwrap(await api.PATCH('/article-categories/{id}', { params: path(id), body: { name } })),
    remove: async (id, reassign_to) =>
      unwrapVoid(
        await api.DELETE('/article-categories/{id}', {
          params: { ...path(id), query: { reassign_to } },
        }),
      ),
  },
  'article-sections': {
    list: async (query) => unwrapPage(await api.GET('/article-sections', { params: { query } })),
    create: async ({ name }) => unwrap(await api.POST('/article-sections', { body: { name } })),
    update: async (id, { name }) =>
      unwrap(await api.PATCH('/article-sections/{id}', { params: path(id), body: { name } })),
    remove: async (id, reassign_to) =>
      unwrapVoid(
        await api.DELETE('/article-sections/{id}', {
          params: { ...path(id), query: { reassign_to } },
        }),
      ),
  },
  'structure-element-types': {
    list: async (query) =>
      unwrapPage(await api.GET('/structure-element-types', { params: { query } })),
    create: async ({ name }) =>
      unwrap(await api.POST('/structure-element-types', { body: { name } })),
    update: async (id, { name }) =>
      unwrap(
        await api.PATCH('/structure-element-types/{id}', { params: path(id), body: { name } }),
      ),
    remove: async (id, reassign_to) =>
      unwrapVoid(
        await api.DELETE('/structure-element-types/{id}', {
          params: { ...path(id), query: { reassign_to } },
        }),
      ),
  },
};

/** Fabrique des clés de cache (R20). Les sélecteurs des autres modules liront ces mêmes listes. */
export const configKeys = {
  all: ['config-lists'] as const,
  list: (key: ConfigListKey) => [...configKeys.all, key] as const,
  page: (key: ConfigListKey, query: ConfigListQuery) => [...configKeys.list(key), query] as const,
};

export function useConfigList(key: ConfigListKey, query: ConfigListQuery, enabled = true) {
  return useQuery({
    queryKey: configKeys.page(key, query),
    queryFn: () => ENDPOINTS[key].list(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useSaveConfigItem(key: ConfigListKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ConfigItemInput }) =>
      id ? ENDPOINTS[key].update(id, input) : ENDPOINTS[key].create(input),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: configKeys.list(key) }),
  });
}

export function useDeleteConfigItem(key: ConfigListKey) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reassignTo }: { id: string; reassignTo?: string }) =>
      ENDPOINTS[key].remove(id, reassignTo),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: configKeys.list(key) }),
  });
}
