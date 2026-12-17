import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';
import { api } from '@/api/client';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { env } from '@/config/env';
import {
  auditLogSchema,
  jobsSchema,
  runOutcomeSchema,
  subscriptionSchema,
  testReportSchema,
  type AuditAction,
  type AuditEntityType,
  type JobName,
  type ReportFrequency,
} from './admin-schemas';

/** Clés de cache (R20). */
export const adminKeys = {
  all: ['admin'] as const,
  jobs: () => [...adminKeys.all, 'jobs'] as const,
  audit: (params: AuditParams) => [...adminKeys.all, 'audit', params] as const,
  people: () => [...adminKeys.all, 'people'] as const,
  subscription: () => ['report-subscription'] as const,
};

/** Documentation interactive de l'API (Swagger), servie par le backend à côté de `/api/v1`. */
export const API_DOCS_URL = `${env.apiUrl.replace(/\/v\d+$/, '')}/docs`;

/* ---------------------------------------------------------------- Tâches planifiées */

export function useJobs() {
  return useQuery({
    queryKey: adminKeys.jobs(),
    queryFn: async () => jobsSchema.parse(unwrap(await api.GET('/admin/jobs'))),
  });
}

export function useRunJob() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async ({ name, force }: { name: JobName; force: boolean }) =>
      runOutcomeSchema.parse(
        unwrap(
          await api.POST('/admin/jobs/{name}/run', {
            params: { path: { name }, query: { force: force || undefined } },
          }),
        ),
      ),
    onSettled: () => queryClient.invalidateQueries({ queryKey: adminKeys.jobs() }),
  });
}

/* ---------------------------------------------------------------- Journal d'audit */

export interface AuditParams {
  page?: number;
  per_page?: number;
  entity_type?: AuditEntityType;
  action?: AuditAction;
  user_id?: string;
  entity_id?: string;
  /** AAAA-MM-JJ : début et fin de journée (heure locale) à l'envoi. */
  from?: string;
  to?: string;
}

const dayBound = (date: string | undefined, end: boolean) =>
  date ? new Date(`${date}T${end ? '23:59:59.999' : '00:00:00'}`).toISOString() : undefined;

const auditListSchema = z.array(auditLogSchema);

export function useAuditLogs(params: AuditParams) {
  return useQuery({
    queryKey: adminKeys.audit(params),
    queryFn: async () => {
      const page = unwrapPage(
        await api.GET('/audit-logs', {
          params: {
            query: { ...params, from: dayBound(params.from, false), to: dayBound(params.to, true) },
          },
        }),
      );
      return { items: auditListSchema.parse(page.items), meta: page.meta };
    },
    placeholderData: keepPreviousData,
  });
}

/** Noms des personnes de l'entreprise (auteur des lignes du journal). */
export function usePeopleNames() {
  return useQuery({
    queryKey: adminKeys.people(),
    queryFn: async () => {
      const { items } = unwrapPage(
        await api.GET('/users', { params: { query: { per_page: 100 } } }),
      );
      return new Map(items.map((user) => [user.id ?? '', user.name ?? '']));
    },
    staleTime: 10 * 60_000,
  });
}

/* ---------------------------------------------------------------- Rapports par e-mail */

export function useReportSubscription(enabled = true) {
  return useQuery({
    queryKey: adminKeys.subscription(),
    queryFn: async () => subscriptionSchema.parse(unwrap(await api.GET('/me/report-subscription'))),
    enabled,
  });
}

export function useSetReportSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: { frequency: ReportFrequency; is_active: boolean }) =>
      subscriptionSchema.parse(unwrap(await api.PUT('/me/report-subscription', { body }))),
    onSuccess: (data) => queryClient.setQueryData(adminKeys.subscription(), data),
  });
}

export function useDeleteReportSubscription() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrapVoid(await api.DELETE('/me/report-subscription')),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: adminKeys.subscription() }),
  });
}

export function useSendTestReport() {
  return useMutation({
    mutationFn: async () =>
      testReportSchema.parse(unwrap(await api.POST('/me/report-subscription/test'))),
  });
}
