import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { Role } from '@/api/permissions';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { UsersSearch } from './users-search';

type Schemas = components['schemas'];
/** Fiche complète (admin, manager, soi-même) ou entrée d'annuaire (collaborateur) : aucun champ n'est supposé présent (R18). */
export type UserView = Schemas['UserView'];
export type UserDetail = Schemas['UserDetail'];
export type DirectoryGroup = Schemas['DirectoryGroup'];
export type InviteUserInput = Schemas['InviteUserDto'];
export type UpdateUserInput = Schemas['UpdateUserDto'];

export function asDetail(user: UserView): UserDetail | null {
  return 'role' in user || 'is_active' in user ? user : null;
}

export interface UsersListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  role?: Role;
  is_active?: boolean;
}

/** Fabrique des clés de cache de la fonctionnalité (R20). */
export const userKeys = {
  all: ['users'] as const,
  lists: () => [...userKeys.all, 'list'] as const,
  list: (params: UsersListParams) => [...userKeys.lists(), params] as const,
  details: () => [...userKeys.all, 'detail'] as const,
  detail: (id: string) => [...userKeys.details(), id] as const,
  directory: () => [...userKeys.all, 'directory'] as const,
};

export function listParams(search: UsersSearch): UsersListParams {
  return {
    page: search.page,
    per_page: search.per_page ?? DEFAULT_PER_PAGE,
    q: search.q,
    sort: search.sort,
    role: search.role,
    is_active: search.is_active,
  };
}

export function useUsersList(params: UsersListParams) {
  return useQuery({
    queryKey: userKeys.list(params),
    queryFn: async () => unwrapPage(await api.GET('/users', { params: { query: params } })),
    // La page précédente reste affichée pendant la lecture de la suivante.
    placeholderData: keepPreviousData,
  });
}

export function useUser(id: string | undefined) {
  return useQuery({
    queryKey: userKeys.detail(id ?? ''),
    queryFn: async () =>
      unwrap(await api.GET('/users/{id}', { params: { path: { id: id ?? '' } } })),
    enabled: Boolean(id),
  });
}

/** Après une écriture : listes, annuaire et sélecteurs de personne sont relus (invalidation ciblée). */
function useInvalidateUsers() {
  const queryClient = useQueryClient();
  return () => {
    void queryClient.invalidateQueries({ queryKey: userKeys.lists() });
    void queryClient.invalidateQueries({ queryKey: userKeys.directory() });
    void queryClient.invalidateQueries({ queryKey: ['picker', 'users'] });
  };
}

export function useDirectory() {
  return useQuery({
    queryKey: userKeys.directory(),
    queryFn: async () => unwrap(await api.GET('/users/directory')),
  });
}

/** Crée le compte et envoie l'e-mail d'invitation (POST /auth/invitations, admin). */
export function useInviteUser() {
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: async (body: InviteUserInput) =>
      unwrap(await api.POST('/auth/invitations', { body })),
    onSuccess: invalidate,
  });
}

export function useResendInvitation() {
  return useMutation({
    mutationFn: async (userId: string) =>
      unwrap(await api.POST('/auth/invitations/{userId}/resend', { params: { path: { userId } } })),
  });
}

export function useUpdateUser() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateUserInput }) =>
      unwrap(await api.PATCH('/users/{id}', { params: { path: { id } }, body })),
    onSuccess: (user, { id }) => {
      queryClient.setQueryData(userKeys.detail(id), user);
      invalidate();
    },
  });
}

/** Suppression définitive : refusée par le serveur (409) si le compte a un historique. */
export function useDeleteUser() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/users/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: userKeys.detail(id) });
      invalidate();
    },
  });
}

/** Désactiver ou réactiver un compte (PATCH /users/{id}, admin). Les règles (dernier admin, soi-même) sont celles du serveur. */
export function useSetUserActive() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateUsers();
  return useMutation({
    mutationFn: async ({ id, active }: { id: string; active: boolean }) =>
      unwrap(
        await api.PATCH('/users/{id}', { params: { path: { id } }, body: { is_active: active } }),
      ),
    onSuccess: (user, { id }) => {
      queryClient.setQueryData(userKeys.detail(id), user);
      invalidate();
    },
  });
}
