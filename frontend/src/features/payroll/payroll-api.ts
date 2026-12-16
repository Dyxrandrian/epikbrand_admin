import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ApiError } from '@/api/api-error';
import { api } from '@/api/client';
import { IDEMPOTENCY_HEADER } from '@/api/idempotency';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type Salary = Schemas['Salary'];
export type SalaryDetail = Schemas['SalaryDetail'];
export type SalaryItem = Schemas['SalaryItem'];
export type SalaryTotals = Schemas['SalaryTotals'];
export type PayrollSummary = Schemas['PayrollSummary'];
export type GenerationResult = Schemas['SalaryGenerationResult'];
export type PresetResult = Schemas['PayrollPresetResult'];
export type PayrollRule = Schemas['PayrollRule'];
export type Compensation = Schemas['Compensation'];
export type CreateRuleInput = Schemas['CreatePayrollRuleDto'];
export type UpdateRuleInput = Schemas['UpdatePayrollRuleDto'];
export type CreateSalaryInput = Schemas['CreateSalaryDto'];
export type UpdateSalaryInput = Schemas['UpdateSalaryDto'];
export type PaySalaryInput = Schemas['PaySalaryDto'];
export type GenerateInput = Schemas['GenerateSalariesDto'];
export type SetCompensationInput = Schemas['SetCompensationDto'];
export type SalaryLineInput = Schemas['SalaryLineDto'];

export type SalaryStatus = Salary['status'];
export type PaymentMethod = PaySalaryInput['method'];
export type RuleType = PayrollRule['rule_type'];
export type RuleBase = NonNullable<PayrollRule['base_kind']>;
export type ItemType = PayrollRule['item_type'];

export const SALARY_STATUSES = [
  'pending',
  'paid',
  'cancelled',
] as const satisfies readonly SalaryStatus[];
export const PAYMENT_METHODS = [
  'virement',
  'mobile_money',
  'especes',
  'cheque',
  'autre',
] as const satisfies readonly PaymentMethod[];
export const RULE_TYPES = ['rate', 'fixed', 'progressive'] as const satisfies readonly RuleType[];
export const RULE_BASES = [
  'base_salary',
  'gross',
  'taxable_income',
] as const satisfies readonly RuleBase[];
export const ITEM_TYPES = ['earning', 'deduction'] as const satisfies readonly ItemType[];
/** Seul modèle de règles proposé par le serveur (installation explicite, jamais automatique). */
export const PAYROLL_PRESET_ID = 'mg-2026';

/**
 * R13 : données de paie jamais stockées localement, jamais dans l'URL, cache court.
 * Toujours relues au montage, oubliées une minute après la fermeture de l'écran.
 */
const PAYROLL_CACHE = { staleTime: 0, gcTime: 60_000 } as const;

export interface SalaryListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  month?: string;
  status?: SalaryStatus;
  user_id?: string;
}

/** Clés de cache (R20) : tout sous « payroll », vidé à la déconnexion (R12). */
export const payrollKeys = {
  all: ['payroll'] as const,
  salaries: () => [...payrollKeys.all, 'salaries'] as const,
  salaryList: (params: SalaryListParams) => [...payrollKeys.salaries(), 'list', params] as const,
  mine: (page: number, perPage: number) =>
    [...payrollKeys.salaries(), 'mine', page, perPage] as const,
  salary: (id: string) => [...payrollKeys.salaries(), 'detail', id] as const,
  summary: (to: string | undefined, months: number) =>
    [...payrollKeys.all, 'summary', to, months] as const,
  rules: () => [...payrollKeys.all, 'rules'] as const,
  compensations: (q: string | undefined, page: number) =>
    [...payrollKeys.all, 'compensations', q, page] as const,
};

const idempotent = (key: string) =>
  ({ [IDEMPOTENCY_HEADER]: key }) as { 'Idempotency-Key': string };

/* ---------- Lectures ---------- */

export function useSalaries(params: Omit<SalaryListParams, 'per_page'> & { per_page?: number }) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: payrollKeys.salaryList(query),
    queryFn: async () => {
      const { status, ...rest } = query;
      return unwrapPage(
        await api.GET('/salaries', {
          params: { query: { ...rest, status: status ? [status] : undefined } },
        }),
      );
    },
    placeholderData: keepPreviousData,
    ...PAYROLL_CACHE,
  });
}

/** Mes bulletins : payés seulement. */
export function useMySalaries(page: number, perPage: number) {
  return useQuery({
    queryKey: payrollKeys.mine(page, perPage),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/salaries/mine', { params: { query: { page, per_page: perPage } } }),
      ),
    placeholderData: keepPreviousData,
    ...PAYROLL_CACHE,
  });
}

export function useSalary(id: string) {
  return useQuery({
    queryKey: payrollKeys.salary(id),
    queryFn: async () => unwrap(await api.GET('/salaries/{id}', { params: { path: { id } } })),
    ...PAYROLL_CACHE,
  });
}

/** Masse salariale sur `months` mois jusqu'à `to` (mois en cours par défaut). */
export function usePayrollSummary(to: string | undefined, months: number) {
  return useQuery({
    queryKey: payrollKeys.summary(to, months),
    queryFn: async () =>
      unwrap(await api.GET('/payroll/summary', { params: { query: { to, months } } })),
    placeholderData: keepPreviousData,
    ...PAYROLL_CACHE,
  });
}

export function usePayrollRules() {
  return useQuery({
    queryKey: payrollKeys.rules(),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/payroll/rules', {
          params: { query: { per_page: 100, sort: 'position,-effective_from' } },
        }),
      ).items,
    ...PAYROLL_CACHE,
  });
}

export function useCompensations(q: string | undefined, page: number) {
  return useQuery({
    queryKey: payrollKeys.compensations(q, page),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/payroll/compensations', {
          params: { query: { q, page, per_page: DEFAULT_PER_PAGE } },
        }),
      ),
    placeholderData: keepPreviousData,
    ...PAYROLL_CACHE,
  });
}

/** PDF reçu avec l'en-tête Authorization, affiché via une URL locale révoquée à la fermeture. */
export async function fetchSalaryPdf(id: string): Promise<Blob> {
  const { data, error, response } = await api.GET('/salaries/{id}/pdf', {
    params: { path: { id }, query: { inline: true } },
    parseAs: 'blob',
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  return data as Blob;
}

/* ---------- Écritures ---------- */

function useInvalidatePayroll() {
  const queryClient = useQueryClient();
  return (detail?: SalaryDetail) => {
    if (detail) queryClient.setQueryData(payrollKeys.salary(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: payrollKeys.all });
  };
}

export function useGenerateSalaries() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async ({ key, body }: { key: string; body: GenerateInput }) =>
      unwrap(await api.POST('/salaries/generate', { params: { header: idempotent(key) }, body })),
    onSuccess: () => invalidate(),
  });
}

export function useCreateSalary() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async (body: CreateSalaryInput) => unwrap(await api.POST('/salaries', { body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useUpdateSalary() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateSalaryInput }) =>
      unwrap(await api.PATCH('/salaries/{id}', { params: { path: { id } }, body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function usePaySalary() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: PaySalaryInput }) =>
      unwrap(
        await api.POST('/salaries/{id}/pay', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useCancelSalary() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.POST('/salaries/{id}/cancel', { params: { path: { id } } })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useDeleteSalary() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/salaries/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: payrollKeys.salary(id) });
      void queryClient.invalidateQueries({ queryKey: payrollKeys.all });
    },
  });
}

export function useSetCompensation() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async ({ userId, body }: { userId: string; body: SetCompensationInput }) =>
      unwrap(
        await api.PUT('/payroll/compensations/{userId}', { params: { path: { userId } }, body }),
      ),
    onSuccess: () => invalidate(),
  });
}

export function useSaveRule() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async ({ id, body }: { id?: string; body: CreateRuleInput }) =>
      id
        ? unwrap(await api.PATCH('/payroll/rules/{id}', { params: { path: { id } }, body }))
        : unwrap(await api.POST('/payroll/rules', { body })),
    onSuccess: () => invalidate(),
  });
}

export function useDeleteRule() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/payroll/rules/{id}', { params: { path: { id } } })),
    onSuccess: () => invalidate(),
  });
}

export function useApplyPreset() {
  const invalidate = useInvalidatePayroll();
  return useMutation({
    mutationFn: async () =>
      unwrap(
        await api.POST('/payroll/rules/presets/{presetId}', {
          params: { path: { presetId: PAYROLL_PRESET_ID } },
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

/** Gestes possibles sur un bulletin (le serveur reste juge). */
export function availableSalaryActions(salary: Pick<Salary, 'status'>) {
  const pending = salary.status === 'pending';
  return {
    pay: pending,
    edit: pending,
    cancel: pending,
    remove: salary.status !== 'paid',
  };
}
