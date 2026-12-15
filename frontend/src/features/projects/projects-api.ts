import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { isApiError } from '@/api/api-error';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import type { ArchivedValue } from '@/components/data/filter-bar';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { ProjectsSearch } from './projects-search';

type Schemas = components['schemas'];
export type Project = Schemas['Project'];
export type ProjectDetail = Schemas['ProjectDetail'];
export type ProjectProfitability = Schemas['ProjectProfitability'];
export type TeamMember = Schemas['TeamMember'];
export type CreateProjectInput = Schemas['CreateProjectDto'];
export type UpdateProjectInput = Schemas['UpdateProjectDto'];
export type DuplicateProjectInput = Schemas['DuplicateProjectDto'];

export const PROJECT_STATUSES = ['pending', 'ongoing', 'delivered'] as const;
export type ProjectStatus = (typeof PROJECT_STATUSES)[number];
export const DEADLINE_FILTERS = ['overdue', 'this_week', 'this_month'] as const;
export type DeadlineFilter = (typeof DEADLINE_FILTERS)[number];

export function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (PROJECT_STATUSES as readonly string[]).includes(value);
}

export function clientName(project: Project): string | null {
  const name = project.client?.company_name;
  return typeof name === 'string' ? name : null;
}

export interface ProjectsListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  archived?: ArchivedValue;
  status?: ProjectStatus;
  client_id?: string;
  deadline?: DeadlineFilter;
}

/** Fabrique des clés de cache des projets (R20). */
export const projectKeys = {
  all: ['projects'] as const,
  lists: () => [...projectKeys.all, 'list'] as const,
  list: (params: ProjectsListParams) => [...projectKeys.lists(), params] as const,
  details: () => [...projectKeys.all, 'detail'] as const,
  detail: (id: string) => [...projectKeys.details(), id] as const,
};

export function listParams(search: ProjectsSearch): ProjectsListParams {
  return {
    page: search.page,
    per_page: search.per_page ?? DEFAULT_PER_PAGE,
    q: search.q,
    sort: search.sort,
    archived: search.archived,
    status: search.status,
    client_id: search.client_id,
    deadline: search.deadline,
  };
}

export function useProjectsList(params: ProjectsListParams) {
  return useQuery({
    queryKey: projectKeys.list(params),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/projects', { params: { query: { ...params, include: ['client'] } } }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useProject(id: string) {
  return useQuery({
    queryKey: projectKeys.detail(id),
    queryFn: async () => unwrap(await api.GET('/projects/{id}', { params: { path: { id } } })),
  });
}

/* ---------- Confirmations demandées par le serveur ---------- */

/**
 * Message d'une réponse 409 CONFIRMATION_REQUIRED (livraison avec tâches ouvertes, suppression
 * en cascade), ou `null` si l'erreur est d'une autre nature. La requête est alors renvoyée avec
 * `?confirm=true` après accord explicite (R34).
 */
export function confirmationMessage(error: unknown): string | null {
  return isApiError(error) && error.is('CONFIRMATION_REQUIRED') ? error.message : null;
}

/* ---------- Écritures ---------- */

function useInvalidateProjects() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    void queryClient.invalidateQueries({ queryKey: projectKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: ['picker', 'projects'] });
    // La fiche client liste ses projets.
    void queryClient.invalidateQueries({ queryKey: ['clients', 'detail'] });
    if (id) void queryClient.invalidateQueries({ queryKey: projectKeys.detail(id) });
  };
}

export function useCreateProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async (body: CreateProjectInput) => unwrap(await api.POST('/projects', { body })),
    onSuccess: () => invalidate(),
  });
}

export function useUpdateProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateProjectInput }) =>
      unwrap(await api.PATCH('/projects/{id}', { params: { path: { id } }, body })),
    onSuccess: (_, { id }) => invalidate(id),
  });
}

export function useChangeProjectStatus() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async ({
      id,
      version,
      status,
      confirm,
    }: {
      id: string;
      version: number;
      status: ProjectStatus;
      confirm?: boolean;
    }) =>
      unwrap(
        await api.PATCH('/projects/{id}/status', {
          params: { path: { id }, query: confirm ? { confirm: true } : {} },
          body: { version, status },
        }),
      ),
    onSuccess: (_, { id }) => invalidate(id),
  });
}

export function useArchiveProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async ({ id, archive }: { id: string; archive: boolean }) =>
      unwrap(
        archive
          ? await api.POST('/projects/{id}/archive', { params: { path: { id } } })
          : await api.POST('/projects/{id}/restore', { params: { path: { id } } }),
      ),
    onSuccess: (_, { id }) => invalidate(id),
  });
}

export function useDuplicateProject() {
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: DuplicateProjectInput }) =>
      unwrap(await api.POST('/projects/{id}/duplicate', { params: { path: { id } }, body })),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteProject() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateProjects();
  return useMutation({
    mutationFn: async ({ id, confirm }: { id: string; confirm?: boolean }) =>
      unwrapVoid(
        await api.DELETE('/projects/{id}', {
          params: { path: { id }, query: confirm ? { confirm: true } : {} },
        }),
      ),
    onSuccess: (_, { id }) => {
      queryClient.removeQueries({ queryKey: projectKeys.detail(id) });
      invalidate();
    },
  });
}
