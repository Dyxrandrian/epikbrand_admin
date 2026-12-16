import type { ReactNode } from 'react';
import {
  AtSign,
  Bell,
  BookOpen,
  CheckSquare,
  FolderKanban,
  GraduationCap,
  Plane,
  Receipt,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { formatDateTime, formatRelative } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { AppNotification } from './notifications-api';

const TYPE_ICONS: Record<AppNotification['type'], LucideIcon> = {
  task_assigned: CheckSquare,
  task_status_changed: CheckSquare,
  task_mention: AtSign,
  project_status_changed: FolderKanban,
  leave_request_created: Plane,
  leave_request_decided: Plane,
  training_request_created: GraduationCap,
  training_request_decided: GraduationCap,
  invoice_overdue: Receipt,
  expense_due: Wallet,
  article_published: BookOpen,
};

/**
 * Une notification : icône du type, titre, texte, date. Non lue : titre en gras et pastille.
 * Le titre est le bouton d'ouverture ; `actions` se place à droite (marquer lue, supprimer).
 */
export function NotificationItem({
  notification,
  onOpen,
  actions,
  compact = false,
}: {
  notification: AppNotification;
  onOpen: () => void;
  actions?: ReactNode;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const Icon = TYPE_ICONS[notification.type] ?? Bell;
  const unread = !notification.is_read;

  return (
    <div
      className={cn(
        'flex gap-3 rounded-md px-3 py-2.5',
        unread ? 'bg-accent/50' : 'bg-transparent',
      )}
    >
      <span
        className="mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-muted-foreground"
        aria-hidden
      >
        <Icon className="size-4" />
      </span>
      <div className="min-w-0 flex-1 space-y-0.5">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            'block w-full rounded-sm text-left text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
            unread ? 'font-semibold text-foreground' : 'font-medium text-foreground',
          )}
        >
          {unread ? <span className="sr-only">{t('notifications.unreadPrefix')} </span> : null}
          {notification.title}
        </button>
        <p
          className={cn(
            'text-sm text-muted-foreground',
            compact ? 'line-clamp-2' : 'whitespace-pre-line',
          )}
        >
          {notification.content}
        </p>
        <time
          dateTime={notification.created_at}
          title={formatDateTime(notification.created_at)}
          className="text-xs text-muted-foreground"
        >
          {formatRelative(notification.created_at)}
        </time>
      </div>
      <div className="flex shrink-0 items-start gap-1">
        {unread ? <span className="mt-2 size-2 rounded-full bg-primary" aria-hidden /> : null}
        {actions}
      </div>
    </div>
  );
}
