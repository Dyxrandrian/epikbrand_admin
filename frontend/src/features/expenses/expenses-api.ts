import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { IDEMPOTENCY_HEADER } from '@/api/idempotency';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type Expense = Schemas['Expense'];
export type ExpenseDetail = Schemas['ExpenseDetail'];
export type ExpenseItem = Schemas['ExpenseItem'];
export type ExpenseTotals = Schemas['ExpenseTotals'];
export type ExpenseCategory = Schemas['ExpenseCategory'];
export type CreateExpenseInput = Schemas['CreateExpenseDto'];
export type UpdateExpenseInput = Schemas['UpdateExpenseDto'];
export type PayExpenseInput = Schemas['PayExpenseDto'];

export type ExpenseStatus = Expense['status'];
export type Recurrence = NonNullable<Expense['recurrence']>;
export type PaymentMethod = NonNullable<Expense['payment_method']>;

export const EXPENSE_STATUSES = [
  'pending',
  'paid',
  'cancelled',
] as const satisfies readonly ExpenseStatus[];
export const RECURRENCES = [
  'weekly',
  'monthly',
  'quarterly',
  'yearly',
] as const satisfies readonly Recurrence[];
export const PAYMENT_METHODS = [
  'virement',
  'mobile_money',
  'especes',
  'cheque',
  'autre',
] as const satisfies readonly PaymentMethod[];

export interface ExpensesListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  status?: ExpenseStatus[];
  category_id?: string;
  project_id?: string;
  user_id?: string;
  date_from?: string;
  date_to?: string;
  overdue?: boolean;
  recurring?: boolean;
  has_receipt?: boolean;
  awaiting_validation?: boolean;
}

/** Clés de cache (R20). */
export const expenseKeys = {
  all: ['expenses'] as const,
  lists: () => [...expenseKeys.all, 'list'] as const,
  list: (params: ExpensesListParams) => [...expenseKeys.lists(), params] as const,
  details: () => [...expenseKeys.all, 'detail'] as const,
  detail: (id: string) => [...expenseKeys.details(), id] as const,
  categories: ['expense-categories', 'options'] as const,
};

const idempotent = (key: string) =>
  ({ [IDEMPOTENCY_HEADER]: key }) as { 'Idempotency-Key': string };

/* ---------- Lectures ---------- */

export function useExpensesList(
  params: Omit<ExpensesListParams, 'per_page'> & { per_page?: number },
) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: expenseKeys.list(query),
    queryFn: async () =>
      unwrapPage(
        await api.GET('/expenses', {
          params: { query: { ...query, include: ['category', 'project', 'user'] } },
        }),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useExpense(id: string) {
  return useQuery({
    queryKey: expenseKeys.detail(id),
    queryFn: async () => unwrap(await api.GET('/expenses/{id}', { params: { path: { id } } })),
  });
}

/** Catégories pour les listes déroulantes (lecture ouverte à tous les rôles). */
export function useExpenseCategories() {
  return useQuery({
    queryKey: expenseKeys.categories,
    queryFn: async () =>
      unwrapPage(
        await api.GET('/expense-categories', {
          params: { query: { per_page: 100, sort: 'name' } },
        }),
      ).items,
    staleTime: 5 * 60_000,
  });
}

/* ---------- Écritures ---------- */

/**
 * Une dépense change la liste, ses totaux, la rentabilité du projet et le compteur
 * « à valider » du menu.
 */
function useInvalidateExpenses() {
  const queryClient = useQueryClient();
  return (detail?: ExpenseDetail) => {
    if (detail) queryClient.setQueryData(expenseKeys.detail(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: expenseKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['projects', 'detail'] });
    void queryClient.invalidateQueries({ queryKey: ['shell', 'counters'] });
  };
}

export function useCreateExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ key, body }: { key: string; body: CreateExpenseInput }) =>
      unwrap(await api.POST('/expenses', { params: { header: idempotent(key) }, body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useUpdateExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateExpenseInput }) =>
      unwrap(await api.PATCH('/expenses/{id}', { params: { path: { id } }, body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export type ExpenseTransition = 'validate' | 'cancel';

export function useExpenseTransition() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ id, action }: { id: string; action: ExpenseTransition }) => {
      const path = { params: { path: { id } } };
      return action === 'validate'
        ? unwrap(await api.POST('/expenses/{id}/validate', path))
        : unwrap(await api.POST('/expenses/{id}/cancel', path));
    },
    onSuccess: (detail) => invalidate(detail),
  });
}

export function usePayExpense() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: PayExpenseInput }) =>
      unwrap(
        await api.POST('/expenses/{id}/pay', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useDeleteExpense() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/expenses/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: expenseKeys.detail(id) });
      invalidate();
    },
  });
}

/** Rattache un justificatif déjà envoyé (POST /files, purpose=receipt) ; il remplace l'ancien. */
export function useAttachReceipt() {
  const invalidate = useInvalidateExpenses();
  return useMutation({
    mutationFn: async ({ id, fileId }: { id: string; fileId: string }) =>
      unwrap(
        await api.PUT('/expenses/{id}/receipt', {
          params: { path: { id } },
          body: { file_id: fileId },
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

/** Détache le justificatif : le serveur supprime aussi le fichier. */
export function useDetachReceipt() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/expenses/{id}/receipt', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      void queryClient.invalidateQueries({ queryKey: expenseKeys.all });
      void queryClient.invalidateQueries({ queryKey: ['files'] });
      void queryClient.invalidateQueries({ queryKey: expenseKeys.detail(id) });
    },
  });
}

/* ---------- Règles d'affichage (miroir du serveur, qui reste juge) ---------- */

export type ExpenseState = 'to_validate' | 'to_pay' | 'paid' | 'cancelled';

/** État lisible : une note en attente est « à valider » puis, une fois validée, « à payer ». */
export function expenseState(
  expense: Pick<Expense, 'status' | 'awaiting_validation'>,
): ExpenseState {
  if (expense.status === 'paid') return 'paid';
  if (expense.status === 'cancelled') return 'cancelled';
  return expense.awaiting_validation ? 'to_validate' : 'to_pay';
}

/**
 * Gestes possibles selon le rôle et l'état.
 * Collaborateur : sa note tant qu'elle attend la validation (modifier, justificatif, annuler).
 * Admin et manager : tout sur une dépense en attente ; titre, catégorie et projet une fois payée.
 */
export function availableExpenseActions(expense: ExpenseDetail, privileged: boolean) {
  const pending = expense.status === 'pending';
  const cancelled = expense.status === 'cancelled';
  const ownDraft = pending && expense.awaiting_validation;
  return {
    edit: privileged ? !cancelled : ownDraft,
    /** Payée : seuls titre, catégorie et projet changent encore. */
    editLimited: privileged && expense.status === 'paid',
    receipt: privileged ? !cancelled : ownDraft,
    validate: privileged && ownDraft,
    pay: privileged && pending,
    cancel: privileged ? pending : ownDraft,
    remove: privileged,
  };
}
