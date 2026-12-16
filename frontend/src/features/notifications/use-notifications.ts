import { useCallback, useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { useAuthStore } from '@/features/auth';
import {
  notificationKeys,
  setUnreadCount,
  useMarkRead,
  type AppNotification,
} from './notifications-api';
import { startNotificationStream, type StreamMessage } from './realtime';

/** Données touchées par chaque type : relues pour que la page ouverte se mette à jour seule. */
const RELATED_KEYS: Partial<Record<AppNotification['type'], readonly (readonly string[])[]>> = {
  task_assigned: [['tasks'], ['projects']],
  task_status_changed: [['tasks'], ['projects']],
  task_mention: [['tasks']],
  project_status_changed: [['projects']],
};

/** Un lien de notification est un chemin interne, jamais une adresse externe. */
function isInternalPath(path: string | null | undefined): path is string {
  return typeof path === 'string' && path.startsWith('/') && !path.startsWith('//');
}

/** Ouvre une notification : marquée lue, puis la page concernée s'affiche. */
export function useOpenNotification() {
  const router = useRouter();
  const markRead = useMarkRead();
  return useCallback(
    (notification: AppNotification) => {
      if (!notification.is_read) markRead.mutate(notification.id);
      if (isInternalPath(notification.redirect_url)) router.history.push(notification.redirect_url);
    },
    [markRead, router],
  );
}

/**
 * Branche le flux temps réel sur l'interface, pour la session en cours : compteur, listes,
 * données liées, et un toast par nouvelle notification. À monter une fois, dans la coque.
 */
export function useNotificationStream() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const open = useOpenNotification();
  const status = useAuthStore((state) => state.status);
  const userId = useAuthStore((state) => state.profile?.id);

  const handle = useCallback(
    (message: StreamMessage) => {
      if (message.unread_count !== null) setUnreadCount(queryClient, message.unread_count);
      if (message.kind === 'unread_count') {
        // Lue ou supprimée dans un autre onglet : les listes affichées changent aussi.
        void queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
        return;
      }
      void queryClient.invalidateQueries({ queryKey: notificationKeys.lists() });
      void queryClient.invalidateQueries({ queryKey: ['shell', 'counters'] });
      if (message.kind !== 'notification') return;

      const { notification } = message;
      for (const key of RELATED_KEYS[notification.type] ?? []) {
        void queryClient.invalidateQueries({ queryKey: key });
      }
      toast(notification.title, {
        id: notification.id,
        description: notification.content,
        action: isInternalPath(notification.redirect_url)
          ? { label: t('notifications.open'), onClick: () => open(notification) }
          : undefined,
      });
    },
    [queryClient, open, t],
  );

  // Le flux vit aussi longtemps que la session ; le gestionnaire, lui, peut changer.
  const handler = useRef(handle);
  useEffect(() => {
    handler.current = handle;
  }, [handle]);

  useEffect(() => {
    if (status !== 'authenticated' || !userId) return;
    return startNotificationStream((message) => handler.current(message));
  }, [status, userId]);
}
