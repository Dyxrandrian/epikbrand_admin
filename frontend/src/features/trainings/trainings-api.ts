import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { Decision, RequestStatus } from '@/features/leave';

type Schemas = components['schemas'];
export type TrainingRequest = Schemas['TrainingRequest'];
export type TrainingSummary = Schemas['TrainingSummary'];
export type CreateTrainingInput = Schemas['CreateTrainingRequestDto'];

export interface TrainingListParams {
  page?: number;
  per_page: number;
  sort?: string;
  status?: RequestStatus;
  user_id?: string;
  from?: string;
  to?: string;
}

/** Clés de cache (R20). */
export const trainingKeys = {
  all: ['trainings'] as const,
  list: (params: TrainingListParams) => [...trainingKeys.all, 'list', params] as const,
  detail: (id: string) => [...trainingKeys.all, 'detail', id] as const,
  summary: (from?: string, to?: string) => [...trainingKeys.all, 'summary', from, to] as const,
};

export function useTrainingRequests(
  params: Omit<TrainingListParams, 'per_page'> & { per_page?: number },
) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: trainingKeys.list(query),
    queryFn: async () => {
      const { status, ...rest } = query;
      return unwrapPage(
        await api.GET('/training-requests', {
          params: { query: { ...rest, status: status ? [status] : undefined } },
        }),
      );
    },
    placeholderData: keepPreviousData,
  });
}

export function useTrainingRequest(id: string) {
  return useQuery({
    queryKey: trainingKeys.detail(id),
    queryFn: async () =>
      unwrap(await api.GET('/training-requests/{id}', { params: { path: { id } } })),
  });
}

/** Formations approuvées par personne sur la période (admin et manager). */
export function useTrainingSummary(from?: string, to?: string) {
  return useQuery({
    queryKey: trainingKeys.summary(from, to),
    queryFn: async () =>
      unwrap(await api.GET('/training-requests/summary', { params: { query: { from, to } } })),
    placeholderData: keepPreviousData,
  });
}

function useInvalidateTrainings() {
  const queryClient = useQueryClient();
  return (detail?: TrainingRequest) => {
    if (detail) queryClient.setQueryData(trainingKeys.detail(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: trainingKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['shell', 'counters'] });
  };
}

export function useCreateTrainingRequest() {
  const invalidate = useInvalidateTrainings();
  return useMutation({
    mutationFn: async (body: CreateTrainingInput) =>
      unwrap(await api.POST('/training-requests', { body })),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useDecideTrainingRequest() {
  const invalidate = useInvalidateTrainings();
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
      if (action === 'approve')
        return unwrap(await api.POST('/training-requests/{id}/approve', init));
      if (action === 'reject')
        return unwrap(await api.POST('/training-requests/{id}/reject', init));
      return unwrap(await api.POST('/training-requests/{id}/cancel', init));
    },
    onSuccess: (detail) => invalidate(detail),
  });
}
