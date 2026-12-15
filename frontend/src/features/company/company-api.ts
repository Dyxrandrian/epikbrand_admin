import { useEffect } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap } from '@/api/unwrap';
import { setCompanyLocale } from '@/lib/company-locale';

type Schemas = components['schemas'];
export type CompanyProfile = Schemas['CompanyProfile'];
export type CompanySettings = Schemas['CompanySettings'];
export type UpdateCompanyInput = Schemas['UpdateCompanyDto'];
export type UpdateCompanySettingsInput = Schemas['UpdateCompanySettingsDto'];

/** Fabrique des clés de cache de l'entreprise (R20). */
export const companyKeys = {
  all: ['company'] as const,
  profile: () => [...companyKeys.all, 'profile'] as const,
  settings: () => [...companyKeys.all, 'settings'] as const,
  usage: () => [...companyKeys.all, 'usage'] as const,
};

export function useCompany() {
  return useQuery({
    queryKey: companyKeys.profile(),
    queryFn: async () => unwrap(await api.GET('/company')),
  });
}

export function useUpdateCompany() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateCompanyInput) => unwrap(await api.PATCH('/company', { body })),
    onSuccess: (company) => queryClient.setQueryData(companyKeys.profile(), company),
  });
}

export function useCompanySettings() {
  return useQuery({
    queryKey: companyKeys.settings(),
    queryFn: async () => unwrap(await api.GET('/company/settings')),
    staleTime: 5 * 60_000,
  });
}

export function useUpdateCompanySettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: UpdateCompanySettingsInput) =>
      unwrap(await api.PATCH('/company/settings', { body })),
    onSuccess: (settings) => {
      queryClient.setQueryData(companyKeys.settings(), settings);
      setCompanyLocale(settings);
    },
  });
}

export function useCompanyUsage(enabled: boolean) {
  return useQuery({
    queryKey: companyKeys.usage(),
    queryFn: async () => unwrap(await api.GET('/company/usage')),
    enabled,
  });
}

/**
 * Devise et fuseau de l'entreprise pour tous les formats (R27), dès l'entrée dans l'application.
 * À monter une fois dans la coque.
 */
export function useCompanyLocaleSync(): void {
  const { data } = useCompanySettings();
  useEffect(() => {
    if (data) setCompanyLocale(data);
  }, [data]);
}
