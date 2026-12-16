import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/api-error';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type Article = Schemas['Article'];
export type ArticleDetail = Schemas['ArticleDetail'];
export type ArticleVersion = Schemas['ArticleVersion'];
export type ArticleVersionDetail = Schemas['ArticleVersionDetail'];
export type ArticleNavigation = Schemas['ArticleNavigation'];
export type StructureGroup = Schemas['StructureGroup'];
export type StructureElement = Schemas['StructureElement'];
export type CreateArticleInput = Schemas['CreateArticleDto'];
export type UpdateArticleInput = Schemas['UpdateArticleDto'];
/** Blocs BlockNote tels que l'API les stocke (validés par le serveur). */
export type ArticleBlocks = ArticleDetail['content'];

export const ARCHIVED_FILTERS = ['exclude', 'only'] as const;
export type ArchivedFilter = (typeof ARCHIVED_FILTERS)[number];

export interface ArticlesListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  section_id?: string;
  category_id?: string;
  uncategorized?: boolean;
  archived?: ArchivedFilter;
}

/** Clés de cache (R20). */
export const articleKeys = {
  all: ['articles'] as const,
  lists: () => [...articleKeys.all, 'list'] as const,
  list: (params: ArticlesListParams) => [...articleKeys.lists(), params] as const,
  navigation: () => [...articleKeys.all, 'navigation'] as const,
  detail: (id: string) => [...articleKeys.all, 'detail', id] as const,
  versions: (id: string, page: number) => [...articleKeys.all, 'versions', id, page] as const,
  version: (id: string, version: number) => [...articleKeys.all, 'version', id, version] as const,
  structure: (q?: string) => ['agency-structure', q ?? ''] as const,
  structureTypes: ['structure-element-types', 'options'] as const,
  sections: ['article-sections', 'options'] as const,
  categories: ['article-categories', 'options'] as const,
};

/* ---------- Lectures ---------- */

export function useArticles(params: Omit<ArticlesListParams, 'per_page'> & { per_page?: number }) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: articleKeys.list(query),
    queryFn: async () => unwrapPage(await api.GET('/articles', { params: { query } })),
    placeholderData: keepPreviousData,
  });
}

/** Sections et catégories avec le nombre d'articles actifs. */
export function useArticleNavigation() {
  return useQuery({
    queryKey: articleKeys.navigation(),
    queryFn: async () => unwrap(await api.GET('/articles/navigation')),
  });
}

export function useArticle(id: string) {
  return useQuery({
    queryKey: articleKeys.detail(id),
    queryFn: async () => unwrap(await api.GET('/articles/{id}', { params: { path: { id } } })),
  });
}

/** Lecture fraîche, hors cache (résolution d'un conflit de version). */
export async function fetchArticle(id: string): Promise<ArticleDetail> {
  return unwrap(await api.GET('/articles/{id}', { params: { path: { id } } }));
}

export function useArticleVersions(id: string, page: number, enabled: boolean) {
  return useQuery({
    queryKey: articleKeys.versions(id, page),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/articles/{id}/versions', {
          params: { path: { id }, query: { page, per_page: 20 } },
        }),
      ),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useArticleVersion(id: string, version: number | null) {
  return useQuery({
    queryKey: articleKeys.version(id, version ?? 0),
    queryFn: async () =>
      unwrap(
        await api.GET('/articles/{id}/versions/{version}', {
          params: { path: { id, version: version ?? 0 } },
        }),
      ),
    enabled: version !== null,
  });
}

export function useSectionOptions() {
  return useQuery({
    queryKey: articleKeys.sections,
    queryFn: async () =>
      unwrapPage(
        await api.GET('/article-sections', { params: { query: { per_page: 100, sort: 'name' } } }),
      ).items,
    staleTime: 5 * 60_000,
  });
}

export function useCategoryOptions() {
  return useQuery({
    queryKey: articleKeys.categories,
    queryFn: async () =>
      unwrapPage(
        await api.GET('/article-categories', {
          params: { query: { per_page: 100, sort: 'name' } },
        }),
      ).items,
    staleTime: 5 * 60_000,
  });
}

export function useAgencyStructure(q: string | undefined) {
  return useQuery({
    queryKey: articleKeys.structure(q),
    queryFn: async () =>
      unwrap(await api.GET('/agency-structure', { params: { query: { q: q || undefined } } })),
    placeholderData: keepPreviousData,
  });
}

/** Export Markdown, reçu avec l'en-tête Authorization (pas de lien direct possible). */
export async function fetchArticleMarkdown(id: string): Promise<Blob> {
  const { data, error, response } = await api.GET('/articles/{id}/export', {
    params: { path: { id }, query: { inline: false } },
    parseAs: 'blob',
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  return data as Blob;
}

/* ---------- Écritures ---------- */

function useInvalidateArticles() {
  const queryClient = useQueryClient();
  return (detail?: ArticleDetail) => {
    if (detail) queryClient.setQueryData(articleKeys.detail(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: articleKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: articleKeys.navigation() });
    void queryClient.invalidateQueries({ queryKey: [...articleKeys.all, 'versions'] });
  };
}

export function useCreateArticle() {
  const invalidate = useInvalidateArticles();
  return useMutation({
    mutationFn: async (body: CreateArticleInput) => unwrap(await api.POST('/articles', { body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

/** `version` : celle lue ; 409 VERSION_CONFLICT si l'article a changé entre-temps. */
export function useUpdateArticle() {
  const invalidate = useInvalidateArticles();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateArticleInput }) =>
      unwrap(await api.PATCH('/articles/{id}', { params: { path: { id } }, body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useRestoreVersion() {
  const invalidate = useInvalidateArticles();
  return useMutation({
    mutationFn: async ({
      id,
      version,
      current,
    }: {
      id: string;
      version: number;
      current: number;
    }) =>
      unwrap(
        await api.POST('/articles/{id}/versions/{version}/restore', {
          params: { path: { id, version } },
          body: { version: current },
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useArchiveArticle() {
  const invalidate = useInvalidateArticles();
  return useMutation({
    mutationFn: async ({ id, archive }: { id: string; archive: boolean }) =>
      archive
        ? unwrap(await api.POST('/articles/{id}/archive', { params: { path: { id } } }))
        : unwrap(await api.POST('/articles/{id}/restore', { params: { path: { id } } })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useDeleteArticle() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateArticles();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/articles/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: articleKeys.detail(id) });
      invalidate();
    },
  });
}

function useInvalidateStructure() {
  const queryClient = useQueryClient();
  return () => void queryClient.invalidateQueries({ queryKey: ['agency-structure'] });
}

export function useSaveStructureElement() {
  const invalidate = useInvalidateStructure();
  return useMutation({
    mutationFn: async ({
      id,
      body,
    }: {
      id?: string;
      body: { type_id: string; value: string; description: string | null };
    }) =>
      id
        ? unwrap(await api.PATCH('/agency-structure/{id}', { params: { path: { id } }, body }))
        : unwrap(await api.POST('/agency-structure', { body })),
    onSuccess: invalidate,
  });
}

export function useDeleteStructureElement() {
  const invalidate = useInvalidateStructure();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/agency-structure/{id}', { params: { path: { id } } })),
    onSuccess: invalidate,
  });
}

/** Types d'éléments de structure (listes de configuration). */
export function useStructureTypes() {
  return useQuery({
    queryKey: articleKeys.structureTypes,
    queryFn: async () =>
      unwrapPage(
        await api.GET('/structure-element-types', {
          params: { query: { per_page: 100, sort: 'name' } },
        }),
      ).items,
    staleTime: 5 * 60_000,
  });
}
