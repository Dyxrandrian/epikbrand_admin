import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/api/client';
import { isApiError } from '@/api/api-error';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import type { ArchivedValue } from '@/components/data/filter-bar';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { ClientsSearch } from './clients-search';

type Schemas = components['schemas'];
export type Client = Schemas['Client'];
export type ClientDetail = Schemas['ClientDetail'];
export type ClientProject = Schemas['ClientProject'];
export type Interaction = Schemas['Interaction'];
export type CreateClientInput = Schemas['CreateClientDto'];
export type UpdateClientInput = Schemas['UpdateClientDto'];
export type CreateInteractionInput = Schemas['CreateInteractionDto'];
export type UpdateInteractionInput = Schemas['UpdateInteractionDto'];

export const INTERACTION_TYPES = ['call', 'email', 'meeting', 'visit', 'other'] as const;
export type InteractionType = (typeof INTERACTION_TYPES)[number];

export function isInteractionType(value: unknown): value is InteractionType {
  return typeof value === 'string' && (INTERACTION_TYPES as readonly string[]).includes(value);
}

export interface ClientsListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  archived?: ArchivedValue;
  has_projects?: boolean;
  has_unpaid_invoices?: boolean;
}

export interface InteractionsParams {
  page?: number;
  per_page: number;
  type?: InteractionType;
}

/** Fabrique des clés de cache du CRM (R20). */
export const clientKeys = {
  all: ['clients'] as const,
  lists: () => [...clientKeys.all, 'list'] as const,
  list: (params: ClientsListParams) => [...clientKeys.lists(), params] as const,
  details: () => [...clientKeys.all, 'detail'] as const,
  detail: (id: string) => [...clientKeys.details(), id] as const,
  interactions: (id: string) => [...clientKeys.detail(id), 'interactions'] as const,
  interactionPage: (id: string, params: InteractionsParams) =>
    [...clientKeys.interactions(id), params] as const,
};

export function listParams(search: ClientsSearch): ClientsListParams {
  return {
    page: search.page,
    per_page: search.per_page ?? DEFAULT_PER_PAGE,
    q: search.q,
    sort: search.sort,
    archived: search.archived,
    has_projects: search.has_projects,
    has_unpaid_invoices: search.has_unpaid_invoices,
  };
}

export function useClientsList(params: ClientsListParams) {
  return useQuery({
    queryKey: clientKeys.list(params),
    queryFn: async () => unwrapPage(await api.GET('/clients', { params: { query: params } })),
    placeholderData: keepPreviousData,
  });
}

export function useClient(id: string) {
  return useQuery({
    queryKey: clientKeys.detail(id),
    queryFn: async () => unwrap(await api.GET('/clients/{id}', { params: { path: { id } } })),
  });
}

/* ---------- Doublons ---------- */

const duplicateSchema = z.object({
  id: z.string(),
  company_name: z.string(),
  email: z.string().nullish(),
  archived: z.boolean().optional(),
});
export type ClientDuplicate = z.infer<typeof duplicateSchema>;

/**
 * Clients semblables d'une réponse 409 POSSIBLE_DUPLICATE (`error.meta.duplicates`), ou `null`
 * si l'erreur est d'une autre nature. Lu avec zod : `meta` est libre dans le contrat (R9).
 */
export function readDuplicates(error: unknown): ClientDuplicate[] | null {
  if (!isApiError(error) || !error.is('POSSIBLE_DUPLICATE')) return null;
  const parsed = z.array(duplicateSchema).safeParse(error.meta?.duplicates);
  return parsed.success ? parsed.data : [];
}

/* ---------- Écritures ---------- */

function useInvalidateClients() {
  const queryClient = useQueryClient();
  return (id?: string) => {
    void queryClient.invalidateQueries({ queryKey: clientKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: ['picker', 'clients'] });
    if (id) void queryClient.invalidateQueries({ queryKey: clientKeys.detail(id) });
  };
}

/** `force` : créer malgré un doublon signalé par le serveur (409 POSSIBLE_DUPLICATE). */
export function useCreateClient() {
  const invalidate = useInvalidateClients();
  return useMutation({
    mutationFn: async ({ body, force }: { body: CreateClientInput; force?: boolean }) =>
      unwrap(
        await api.POST('/clients', {
          body,
          params: { query: force ? { force: true } : {} },
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

/** La version lue est renvoyée : un 409 VERSION_CONFLICT signale une modification concurrente. */
export function useUpdateClient() {
  const invalidate = useInvalidateClients();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateClientInput }) =>
      unwrap(await api.PATCH('/clients/{id}', { params: { path: { id } }, body })),
    onSuccess: (client) => invalidate(client.id),
  });
}

export function useArchiveClient() {
  const invalidate = useInvalidateClients();
  return useMutation({
    mutationFn: async ({ id, archive }: { id: string; archive: boolean }) =>
      unwrap(
        archive
          ? await api.POST('/clients/{id}/archive', { params: { path: { id } } })
          : await api.POST('/clients/{id}/restore', { params: { path: { id } } }),
      ),
    onSuccess: (_, { id }) => invalidate(id),
  });
}

/** Suppression définitive : refusée (409) si le client a des projets, factures ou interactions. */
export function useDeleteClient() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateClients();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/clients/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: clientKeys.detail(id) });
      invalidate();
    },
  });
}

/* ---------- Interactions ---------- */

export function useClientInteractions(clientId: string, params: InteractionsParams) {
  return useQuery({
    queryKey: clientKeys.interactionPage(clientId, params),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/clients/{clientId}/interactions', {
          params: {
            path: { clientId },
            query: { ...params, include: ['author'], sort: '-interaction_date' },
          },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

/** Une interaction change l'historique et les statistiques de la fiche : tout le détail est relu. */
function useInvalidateClient() {
  const queryClient = useQueryClient();
  return (clientId: string) =>
    queryClient.invalidateQueries({ queryKey: clientKeys.detail(clientId) });
}

export function useCreateInteraction(clientId: string) {
  const invalidate = useInvalidateClient();
  return useMutation({
    mutationFn: async (body: CreateInteractionInput) =>
      unwrap(
        await api.POST('/clients/{clientId}/interactions', {
          params: { path: { clientId } },
          body,
        }),
      ),
    onSuccess: () => invalidate(clientId),
  });
}

export function useUpdateInteraction(clientId: string) {
  const invalidate = useInvalidateClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateInteractionInput }) =>
      unwrap(await api.PATCH('/interactions/{id}', { params: { path: { id } }, body })),
    onSuccess: () => invalidate(clientId),
  });
}

export function useDeleteInteraction(clientId: string) {
  const invalidate = useInvalidateClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/interactions/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidate(clientId),
  });
}
