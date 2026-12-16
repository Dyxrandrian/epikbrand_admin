import { readEnum, readPage } from '@/components/data/list-search';
import { NOTIFICATION_TYPES, type NotificationType } from './notifications-api';

export const NOTIFICATION_VIEWS = ['all', 'unread', 'preferences'] as const;
export type NotificationView = (typeof NOTIFICATION_VIEWS)[number];

/** État de la page Notifications dans l'URL (R21). */
export interface NotificationsSearch {
  view?: NotificationView;
  type?: NotificationType;
  page?: number;
}

export function validateNotificationsSearch(search: Record<string, unknown>): NotificationsSearch {
  return {
    view: readEnum(search.view, NOTIFICATION_VIEWS),
    type: readEnum(search.type, NOTIFICATION_TYPES),
    page: readPage(search.page),
  };
}
