import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage } from '@/api/unwrap';
import { workspaceHost, workspaceOrigin } from '@/config/workspace';

type Schemas = components['schemas'];
export type PlatformCompany = Schemas['PlatformCompany'];
export type CreateCompanyInput = Schemas['CreatePlatformCompanyDto'];
export type UpdateCompanyInput = Schemas['UpdatePlatformCompanyDto'];
export type SlugAvailability = Schemas['SlugAvailability'];
export type CompanyStatus = PlatformCompany['status'];

export interface CompaniesParams {
  page?: number;
  per_page?: number;
  q?: string;
  status?: CompanyStatus;
  sort?: string;
}

/** Clés de cache (R20). */
export const platformKeys = {
  all: ['platform'] as const,
  companies: (params: CompaniesParams) => [...platformKeys.all, 'companies', params] as const,
  slug: (slug: string) => [...platformKeys.all, 'slug', slug] as const,
};

/** Adresse de l'espace d'une entreprise (sous-domaine, étape marque blanche). */
export const companyHost = workspaceHost;
export const companyOrigin = workspaceOrigin;

/** Même règle que le serveur : 3 à 40 caractères, minuscules, chiffres, tirets internes. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export function slugify(name: string): string {
  return name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40)
    .replace(/-+$/g, '');
}

export function useCompanies(params: CompaniesParams) {
  return useQuery({
    queryKey: platformKeys.companies(params),
    queryFn: async () =>
      unwrapPage(await api.GET('/platform/companies', { params: { query: params } })),
    placeholderData: keepPreviousData,
  });
}

export function useSlugAvailability(slug: string) {
  return useQuery({
    queryKey: platformKeys.slug(slug),
    queryFn: async () =>
      unwrap(
        await api.GET('/platform/companies/slug-availability', { params: { query: { slug } } }),
      ),
    enabled: SLUG_PATTERN.test(slug),
    staleTime: 10_000,
  });
}

export function useCreateCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, key }: { body: CreateCompanyInput; key: string }) =>
      unwrap(
        await api.POST('/platform/companies', {
          params: { header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

export function useUpdateCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateCompanyInput }) =>
      unwrap(await api.PATCH('/platform/companies/{id}', { params: { path: { id } }, body })),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

export function useResendInvitation() {
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(
        await api.POST('/platform/companies/{id}/resend-invitation', { params: { path: { id } } }),
      ),
  });
}

export type PlatformAdmin = Schemas['PlatformAdmin'];
export type AddAdminInput = Schemas['AddPlatformAdminDto'];
export type UpdateAdminInput = Schemas['UpdatePlatformAdminDto'];

const adminsKey = (companyId: string) => [...platformKeys.all, 'admins', companyId] as const;

export function useCompanyAdmins(companyId: string) {
  return useQuery({
    queryKey: adminsKey(companyId),
    queryFn: async () =>
      unwrap(
        await api.GET('/platform/companies/{id}/admins', { params: { path: { id: companyId } } }),
      ),
  });
}

export function useAddAdmin(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ body, key }: { body: AddAdminInput; key: string }) =>
      unwrap(
        await api.POST('/platform/companies/{id}/admins', {
          params: { path: { id: companyId }, header: { 'Idempotency-Key': key } },
          body,
        }),
      ),
    // La liste des entreprises affiche les compteurs de membres et le premier administrateur.
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}

export function useUpdateAdmin(companyId: string) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ userId, body }: { userId: string; body: UpdateAdminInput }) =>
      unwrap(
        await api.PATCH('/platform/companies/{id}/admins/{userId}', {
          params: { path: { id: companyId, userId } },
          body,
        }),
      ),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: platformKeys.all }),
  });
}
