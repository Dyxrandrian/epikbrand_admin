import { useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { BellOff, CheckCheck, Inbox, Mail, MailOpen, Settings, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTablePagination } from '@/components/data/data-table-pagination';
import { SelectFilter, type FilterOption } from '@/components/data/filter-bar';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { NotificationItem } from './notification-item';
import { ReportSubscriptionSection } from '@/features/admin';
import { NotificationPreferences } from './notification-preferences';
import {
  NOTIFICATION_TYPES,
  useDeleteNotification,
  useMarkAllRead,
  useMarkRead,
  useNotificationsList,
  useUnreadCount,
  type AppNotification,
  type NotificationType,
} from './notifications-api';
import {
  NOTIFICATION_VIEWS,
  type NotificationView,
  type NotificationsSearch,
} from './notifications-search';
import { useOpenNotification } from './use-notifications';

const route = getRouteApi('/app/notifications');
const PER_PAGE = 25;

const VIEW_ICONS = { all: Inbox, unread: Mail, preferences: Settings } as const;

const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

export function NotificationsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const view: NotificationView = search.view ?? 'all';
  const unread = useUnreadCount().data ?? 0;
  const markAll = useMarkAllRead();

  const setSearch = (patch: Partial<NotificationsSearch>) =>
    void navigate({
      search: (previous) => ({ ...previous, page: undefined, ...patch }),
      replace: true,
    });

  const readAll = async () => {
    try {
      const result = await markAll.mutateAsync();
      toast.success(t('notifications.allRead', { count: result.updated }));
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <Page
      title={t('notifications.title')}
      description={t('notifications.description')}
      actions={
        view !== 'preferences' && unread > 0 ? (
          <Button variant="outline" onClick={() => void readAll()} disabled={markAll.isPending}>
            <CheckCheck />
            {t('notifications.markAllRead')}
          </Button>
        ) : null
      }
    >
      <nav
        aria-label={t('notifications.views.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {NOTIFICATION_VIEWS.map((item) => {
          const Icon = VIEW_ICONS[item];
          return (
            <Link
              key={item}
              from="/notifications"
              to="/notifications"
              search={(previous) => ({
                ...previous,
                view: item === 'all' ? undefined : item,
                page: undefined,
              })}
              replace
              aria-current={item === view ? 'page' : undefined}
              className={TAB_CLASS}
            >
              <Icon className="size-4" aria-hidden />
              {item === 'unread' && unread > 0
                ? t('notifications.views.unreadCount', { count: unread })
                : t(`notifications.views.${item}` as const)}
            </Link>
          );
        })}
      </nav>

      {view === 'preferences' ? (
        <div className="space-y-6">
          <NotificationPreferences />
          <ReportSubscriptionSection />
        </div>
      ) : (
        <NotificationList
          unreadOnly={view === 'unread'}
          type={search.type}
          page={search.page ?? 1}
          onTypeChange={(type) => setSearch({ type })}
          onPageChange={(page) =>
            void navigate({ search: (previous) => ({ ...previous, page }), replace: true })
          }
        />
      )}
    </Page>
  );
}

function NotificationList({
  unreadOnly,
  type,
  page,
  onTypeChange,
  onPageChange,
}: {
  unreadOnly: boolean;
  type: NotificationType | undefined;
  page: number;
  onTypeChange: (type: NotificationType | undefined) => void;
  onPageChange: (page: number) => void;
}) {
  const { t } = useTranslation();
  const list = useNotificationsList({
    page,
    per_page: PER_PAGE,
    is_read: unreadOnly ? false : undefined,
    type,
  });
  const open = useOpenNotification();
  const items = list.data?.items ?? [];
  const typeOptions: FilterOption<NotificationType>[] = NOTIFICATION_TYPES.map((value) => ({
    value,
    label: t(`notifications.types.${value}` as const),
  }));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SelectFilter
          label={t('notifications.typeFilter')}
          value={type}
          options={typeOptions}
          onChange={onTypeChange}
        />
      </div>
      {list.isPending ? <LoadingState rows={6} /> : null}
      {list.isError ? <ErrorState error={list.error} onRetry={() => void list.refetch()} /> : null}
      {list.isSuccess && items.length === 0 ? (
        <EmptyState
          icon={BellOff}
          title={
            type
              ? t('notifications.emptyFiltered')
              : unreadOnly
                ? t('notifications.emptyUnread')
                : t('notifications.empty')
          }
          description={unreadOnly && !type ? t('notifications.emptyUnreadHint') : undefined}
          action={
            type ? (
              <Button variant="outline" size="sm" onClick={() => onTypeChange(undefined)}>
                {t('filters.reset')}
              </Button>
            ) : undefined
          }
        />
      ) : null}
      {items.length > 0 ? (
        <ul
          className="divide-y divide-border rounded-lg border border-border bg-card"
          aria-busy={list.isFetching}
        >
          {items.map((notification) => (
            <li key={notification.id} className="p-1">
              <NotificationItem
                notification={notification}
                onOpen={() => open(notification)}
                actions={<RowActions notification={notification} />}
              />
            </li>
          ))}
        </ul>
      ) : null}
      {list.data && (list.data.meta.total_pages ?? 1) > 1 ? (
        <DataTablePagination meta={list.data.meta} onPageChange={onPageChange} />
      ) : null}
    </div>
  );
}

function RowActions({ notification }: { notification: AppNotification }) {
  const { t } = useTranslation();
  const markRead = useMarkRead();
  const remove = useDeleteNotification();
  const [confirm, setConfirm] = useState(false);

  return (
    <>
      {notification.is_read ? null : (
        <Button
          variant="ghost"
          size="icon-sm"
          aria-label={t('notifications.markRead', { title: notification.title })}
          title={t('notifications.markReadShort')}
          disabled={markRead.isPending}
          onClick={() =>
            markRead.mutate(notification.id, {
              onError: (error) => toast.error(errorMessage(error, t)),
            })
          }
        >
          <MailOpen />
        </Button>
      )}
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={t('notifications.delete', { title: notification.title })}
        title={t('notifications.deleteShort')}
        onClick={() => setConfirm(true)}
      >
        <Trash2 />
      </Button>
      <ConfirmDialog
        open={confirm}
        onOpenChange={setConfirm}
        title={t('notifications.deleteTitle', { title: notification.title })}
        confirmLabel={t('notifications.deleteShort')}
        tone="destructive"
        onConfirm={async () => {
          await remove.mutateAsync(notification.id);
          toast.success(t('notifications.deleted'));
        }}
      />
    </>
  );
}
