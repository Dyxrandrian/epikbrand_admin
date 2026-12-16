import {
  keepPreviousData,
  useMutation,
  useQuery,
  useQueryClient,
  type QueryClient,
} from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';

type Schemas = components['schemas'];
export type AppNotification = Schemas['Notification'];
export type NotificationType = AppNotification['type'];
export type NotificationPreference = Schemas['NotificationPreference'];

export const NOTIFICATION_TYPES = [
  'task_assigned',
  'task_status_changed',
  'project_status_changed',
  'task_mention',
  'leave_request_created',
  'leave_request_decided',
  'training_request_created',
  'training_request_decided',
  'invoice_overdue',
  'expense_due',
  'article_published',
] as const satisfies readonly NotificationType[];

export interface NotificationsListParams {
  page?: number;
  per_page: number;
  is_read?: boolean;
  type?: NotificationType;
}

/** Clés de cache (R20). */
export const notificationKeys = {
  all: ['notifications'] as const,
  lists: () => [...notificationKeys.all, 'list'] as const,
  list: (params: NotificationsListParams) => [...notificationKeys.lists(), params] as const,
  unread: () => [...notificationKeys.all, 'unread'] as const,
  preferences: () => [...notificationKeys.all, 'preferences'] as const,
};

/** Compteurs du menu (module coque) : clé écrite en clair pour ne pas dépendre de la coque. */
const COUNTERS_KEY = ['shell', 'counters'] as const;

/* ---------- Lectures ---------- */

export function useNotificationsList(params: NotificationsListParams, enabled = true) {
  return useQuery({
    queryKey: notificationKeys.list(params),
    queryFn: async () => unwrapPage(await api.GET('/notifications', { params: { query: params } })),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/**
 * Nombre de non-lues. Le flux temps réel le tient à jour ; la relecture périodique ne sert
 * que de filet si le flux est coupé.
 */
export function useUnreadCount() {
  return useQuery({
    queryKey: notificationKeys.unread(),
    queryFn: async () => unwrap(await api.GET('/notifications/unread-count')).unread_count,
    staleTime: 60_000,
    refetchInterval: 5 * 60_000,
  });
}

export function useNotificationPreferences() {
  return useQuery({
    queryKey: notificationKeys.preferences(),
    queryFn: async () => unwrap(await api.GET('/notifications/preferences')),
  });
}

/* ---------- Cache partagé (actions et flux temps réel) ---------- */

/** Le compteur du badge et celui du menu latéral suivent la même valeur. */
export function setUnreadCount(queryClient: QueryClient, count: number): void {
  queryClient.setQueryData<number>(notificationKeys.unread(), count);
  queryClient.setQueryData<Record<string, unknown>>(COUNTERS_KEY, (counters) =>
    counters ? { ...counters, notifications: { unread: count } } : counters,
  );
}

/* ---------- Écritures ---------- */

export function useMarkRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrap(await api.POST('/notifications/{id}/read', { params: { path: { id } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      void queryClient.invalidateQueries({ queryKey: COUNTERS_KEY });
    },
  });
}

export function useMarkAllRead() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async () => unwrap(await api.POST('/notifications/read-all')),
    onSuccess: (result) => {
      setUnreadCount(queryClient, result.unread_count);
      void queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
    },
  });
}

export function useDeleteNotification() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/notifications/{id}', { params: { path: { id } } })),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: notificationKeys.all });
      void queryClient.invalidateQueries({ queryKey: COUNTERS_KEY });
    },
  });
}

/** Un interrupteur changé est enregistré tout de suite ; en cas d'échec, il revient en arrière. */
export function useUpdatePreference() {
  const queryClient = useQueryClient();
  const key = notificationKeys.preferences();
  return useMutation({
    mutationFn: async (item: { type: NotificationType; in_app?: boolean; email?: boolean }) =>
      unwrap(await api.PATCH('/notifications/preferences', { body: { preferences: [item] } })),
    onMutate: async (item) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<NotificationPreference[]>(key);
      queryClient.setQueryData<NotificationPreference[]>(key, (list) =>
        list?.map((pref) => (pref.type === item.type ? { ...pref, ...item } : pref)),
      );
      return { previous };
    },
    onError: (_error, _item, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
    },
    onSuccess: (list) => queryClient.setQueryData(key, list),
  });
}
