import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type LeaveRequest = Schemas['LeaveRequest'];
export type LeaveRequestDetail = Schemas['LeaveRequestDetail'];
export type LeaveBalanceLine = Schemas['LeaveBalanceLine'];
export type LeaveBalances = Schemas['LeaveBalances'];
export type LeaveCalendar = Schemas['LeaveCalendar'];
export type LeaveType = Schemas['LeaveType'];
export type CreateLeaveRequestInput = Schemas['CreateLeaveRequestDto'];
export type SetLeaveBalanceInput = Schemas['SetLeaveBalanceDto'];

export type RequestStatus = LeaveRequest['status'];
export type CalendarView = LeaveCalendar['view'];

export const REQUEST_STATUSES = [
  'pending',
  'approved',
  'rejected',
  'cancelled',
] as const satisfies readonly RequestStatus[];
export const CALENDAR_VIEWS = ['month', 'week'] as const satisfies readonly CalendarView[];

export interface LeaveListParams {
  page?: number;
  per_page: number;
  sort?: string;
  status?: RequestStatus;
  user_id?: string;
  leave_type_id?: string;
  from?: string;
  to?: string;
}

/** Clés de cache (R20). */
export const leaveKeys = {
  all: ['leave'] as const,
  lists: () => [...leaveKeys.all, 'list'] as const,
  list: (params: LeaveListParams) => [...leaveKeys.lists(), params] as const,
  detail: (id: string) => [...leaveKeys.all, 'detail', id] as const,
  calendar: (view: CalendarView, date: string) =>
    [...leaveKeys.all, 'calendar', view, date] as const,
  balances: (year: number, userId?: string) =>
    [...leaveKeys.all, 'balances', year, userId ?? 'me'] as const,
  types: ['leave-types', 'options'] as const,
};

/* ---------- Lectures ---------- */

/** La liste contient toujours le demandeur et le type (le serveur refuse `include`). */
export function useLeaveRequests(
  params: Omit<LeaveListParams, 'per_page'> & { per_page?: number },
) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: leaveKeys.list(query),
    queryFn: async () => {
      const { status, ...rest } = query;
      return unwrapPage(
        await api.GET('/leave-requests', {
          params: { query: { ...rest, status: status ? [status] : undefined } },
        }),
      );
    },
    placeholderData: keepPreviousData,
  });
}

export function useLeaveRequest(id: string) {
  return useQuery({
    queryKey: leaveKeys.detail(id),
    queryFn: async () =>
      unwrap(await api.GET('/leave-requests/{id}', { params: { path: { id } } })),
  });
}

/** Absences approuvées du mois ou de la semaine qui contient `date`. */
export function useLeaveCalendar(view: CalendarView, date: string) {
  return useQuery({
    queryKey: leaveKeys.calendar(view, date),
    queryFn: async () =>
      unwrap(await api.GET('/leave-requests/calendar', { params: { query: { view, date } } })),
    placeholderData: keepPreviousData,
  });
}

/** Soldes d'une personne (soi-même sans `userId` ; admin et manager peuvent viser quelqu'un). */
export function useLeaveBalances(year: number, userId?: string, enabled = true) {
  return useQuery({
    queryKey: leaveKeys.balances(year, userId),
    queryFn: async () =>
      unwrap(await api.GET('/leave-balances', { params: { query: { year, user_id: userId } } })),
    enabled,
  });
}

export function useLeaveTypes() {
  return useQuery({
    queryKey: leaveKeys.types,
    queryFn: async () =>
      unwrapPage(
        await api.GET('/leave-types', { params: { query: { per_page: 100, sort: 'name' } } }),
      ).items,
    staleTime: 5 * 60_000,
  });
}

/* ---------- Écritures ---------- */

/** Une demande change listes, calendrier, soldes et le compteur « à valider » du menu. */
function useInvalidateLeave() {
  const queryClient = useQueryClient();
  return (detail?: LeaveRequestDetail) => {
    if (detail) queryClient.setQueryData(leaveKeys.detail(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: leaveKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['shell', 'counters'] });
  };
}

export function useCreateLeaveRequest() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: async (body: CreateLeaveRequestInput) =>
      unwrap(await api.POST('/leave-requests', { body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export type Decision = 'approve' | 'reject' | 'cancel';

export function useDecideLeaveRequest() {
  const invalidate = useInvalidateLeave();
  return useMutation({
    mutationFn: async ({
      id,
      action,
      comment,
    }: {
      id: string;
      action: Decision;
      comment?: string;
    }) => {
      const init = { params: { path: { id } }, body: comment ? { comment } : {} };
      if (action === 'approve') return unwrap(await api.POST('/leave-requests/{id}/approve', init));
      if (action === 'reject') return unwrap(await api.POST('/leave-requests/{id}/reject', init));
      return unwrap(await api.POST('/leave-requests/{id}/cancel', init));
    },
    onSuccess: (detail) => invalidate(detail),
  });
}

/** Quota annuel d'une personne pour un type (administrateur). */
export function useSetLeaveBalance() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (body: SetLeaveBalanceInput) =>
      unwrap(await api.PUT('/leave-balances', { body })),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: leaveKeys.all }),
  });
}

/* ---------- Règles d'affichage (miroir du serveur, qui reste juge) ---------- */

/**
 * Seul le demandeur annule une demande en attente (les autres la rejettent) ; admin et manager
 * annulent une demande approuvée (les jours reviennent au solde). Refusée ou annulée : close.
 * On ne décide jamais de sa propre demande. Même règle pour les formations.
 */
export function availableRequestActions(
  request: { status: RequestStatus; user_id: string },
  privileged: boolean,
  meId: string | undefined,
) {
  const own = request.user_id === meId;
  const pending = request.status === 'pending';
  return {
    approve: privileged && pending && !own,
    reject: privileged && pending && !own,
    cancel: pending ? own : request.status === 'approved' && privileged,
  };
}
