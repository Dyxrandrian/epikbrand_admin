import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Bell, BellOff, CheckCheck, Settings } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { NotificationItem } from './notification-item';
import { useMarkAllRead, useNotificationsList, useUnreadCount } from './notifications-api';
import { useOpenNotification } from './use-notifications';

const PREVIEW_COUNT = 8;

/** Cloche de la barre du haut : compteur en direct et dernières notifications. */
export function NotificationBell() {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const unread = useUnreadCount().data ?? 0;
  const latest = useNotificationsList({ page: 1, per_page: PREVIEW_COUNT }, open);
  const markAll = useMarkAllRead();
  const openNotification = useOpenNotification();
  const label =
    unread > 0 ? t('shell.notificationsUnread', { count: unread }) : t('shell.notifications');
  const items = latest.data?.items ?? [];

  const readAll = async () => {
    try {
      await markAll.mutateAsync();
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" aria-label={label} title={label} className="relative">
          <Bell />
          {unread > 0 ? (
            <span
              aria-hidden
              className="pointer-events-none absolute -top-1 -right-1.5 grid h-4 min-w-4 place-items-center rounded-full bg-alert px-1 text-[0.625rem] leading-none font-medium text-alert-foreground tabular-nums ring-2 ring-background"
            >
              {unread > 99 ? '99+' : unread}
            </span>
          ) : null}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[min(24rem,calc(100vw-1.5rem))] p-0">
        <div className="flex items-center gap-2 border-b border-border px-3 py-2">
          <h2 className="flex-1 text-sm font-semibold">{t('notifications.title')}</h2>
          {unread > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => void readAll()}
              disabled={markAll.isPending}
            >
              <CheckCheck />
              {t('notifications.markAllRead')}
            </Button>
          ) : null}
          <Button variant="ghost" size="icon-sm" asChild>
            <Link
              to="/notifications"
              search={{ view: 'preferences' }}
              aria-label={t('notifications.preferences.title')}
              title={t('notifications.preferences.title')}
              onClick={() => setOpen(false)}
            >
              <Settings />
            </Link>
          </Button>
        </div>
        <div className="max-h-[min(28rem,70vh)] overflow-y-auto p-1" aria-busy={latest.isFetching}>
          {latest.isPending ? <LoadingState rows={4} className="p-2" /> : null}
          {latest.isError ? (
            <ErrorState error={latest.error} onRetry={() => void latest.refetch()} />
          ) : null}
          {latest.isSuccess && items.length === 0 ? (
            <p className="flex flex-col items-center gap-2 px-3 py-8 text-center text-sm text-muted-foreground">
              <BellOff className="size-5" aria-hidden />
              {t('notifications.empty')}
            </p>
          ) : null}
          {items.length > 0 ? (
            <ul className="space-y-0.5">
              {items.map((notification) => (
                <li key={notification.id}>
                  <NotificationItem
                    notification={notification}
                    compact
                    onOpen={() => {
                      setOpen(false);
                      openNotification(notification);
                    }}
                  />
                </li>
              ))}
            </ul>
          ) : null}
        </div>
        <div className="border-t border-border p-1">
          <Button variant="ghost" size="sm" className="w-full" asChild>
            <Link to="/notifications" onClick={() => setOpen(false)}>
              {t('notifications.seeAll')}
            </Link>
          </Button>
        </div>
      </PopoverContent>
    </Popover>
  );
}
