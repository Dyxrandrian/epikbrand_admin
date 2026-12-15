import { CalendarClock, MessageSquare } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { formatDate } from '@/lib/format';
import { initials } from '@/lib/initials';
import { cn } from '@/lib/utils';
import {
  isTaskPriority,
  isTaskStatus,
  type Task,
  type TaskLabel,
  type TaskPerson,
} from './tasks-api';

const STATUS_DOT = {
  todo: 'bg-muted-foreground',
  in_progress: 'bg-primary',
  review: 'bg-warning',
  done: 'bg-success',
} as const;

export function TaskStatusBadge({ status }: { status: string | undefined }) {
  const { t } = useTranslation();
  if (!isTaskStatus(status)) return null;
  return (
    <Badge variant="outline" className="gap-1.5">
      <span className={cn('size-2 rounded-full', STATUS_DOT[status])} aria-hidden />
      {t(`tasks.status.${status}` as const)}
    </Badge>
  );
}

export function StatusDot({ status }: { status: string }) {
  return isTaskStatus(status) ? (
    <span className={cn('size-2 shrink-0 rounded-full', STATUS_DOT[status])} aria-hidden />
  ) : null;
}

/** Priorité : seules « haute » et « urgente » attirent l'œil ; « basse » et « moyenne » restent discrètes. */
export function TaskPriorityBadge({
  priority,
  quiet = false,
}: {
  priority: string | null | undefined;
  /** Masque basse et moyenne (cartes, listes denses). */
  quiet?: boolean;
}) {
  const { t } = useTranslation();
  if (!isTaskPriority(priority)) return null;
  if (quiet && (priority === 'low' || priority === 'medium')) return null;
  return (
    <Badge
      variant={
        priority === 'urgent' ? 'destructive' : priority === 'high' ? 'default' : 'secondary'
      }
    >
      {t(`tasks.priority.${priority}` as const)}
    </Badge>
  );
}

/**
 * Couleur d'étiquette choisie par l'utilisateur dans Réglages › Listes : c'est une donnée, pas un
 * jeton de thème ; elle ne sert qu'à une pastille, le texte garde les couleurs du thème (R31).
 */
export function LabelChip({ label, className }: { label: TaskLabel; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex max-w-40 items-center gap-1 rounded-full border border-border px-2 py-0.5 text-xs text-foreground',
        className,
      )}
    >
      <span
        className="size-2 shrink-0 rounded-full"
        style={{ backgroundColor: label.color }}
        aria-hidden
      />
      <span className="truncate">{label.name}</span>
    </span>
  );
}

export function PersonAvatar({
  person,
  size = 'sm',
}: {
  person: TaskPerson;
  size?: 'sm' | 'default';
}) {
  return (
    <Avatar size={size}>
      {person.avatar_url ? <AvatarImage src={mediaUrl(person.avatar_url)} alt="" /> : null}
      <AvatarFallback>{initials(person.name)}</AvatarFallback>
    </Avatar>
  );
}

/** Avatars empilés ; les noms restent lisibles par un lecteur d'écran et au survol. */
export function AssigneeStack({ people, max = 3 }: { people: TaskPerson[]; max?: number }) {
  const { t } = useTranslation();
  if (people.length === 0) return null;
  const names = people.map((person) => person.name).join(', ');
  return (
    <span className="flex items-center -space-x-1.5" title={names}>
      <span className="sr-only">{t('tasks.assignedTo', { names })}</span>
      {people.slice(0, max).map((person) => (
        <span key={person.id} aria-hidden className="rounded-full ring-2 ring-card">
          <PersonAvatar person={person} />
        </span>
      ))}
      {people.length > max ? (
        <span
          aria-hidden
          className="flex size-6 items-center justify-center rounded-full bg-muted text-[10px] font-medium text-muted-foreground ring-2 ring-card"
        >
          +{people.length - max}
        </span>
      ) : null}
    </span>
  );
}

/** Échéance (rouge si dépassée), sous-tâches et commentaires : la ligne de méta d'une carte. */
export function TaskMeta({ task }: { task: Task }) {
  const { t } = useTranslation();
  const subtasks = task.subtasks_summary;
  return (
    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
      {task.end_date ? (
        <span
          className={cn(
            'inline-flex items-center gap-1 tabular-nums',
            task.is_overdue && 'font-medium text-destructive',
          )}
        >
          <CalendarClock className="size-3.5" aria-hidden />
          {formatDate(task.end_date, 'short')}
          {task.is_overdue ? <span className="sr-only">{t('tasks.overdue')}</span> : null}
        </span>
      ) : null}
      {subtasks.total > 0 ? (
        <span className="tabular-nums">
          {t('tasks.subtasksCount', { done: subtasks.done, total: subtasks.total })}
        </span>
      ) : null}
      {task.comments_count > 0 ? (
        <span className="inline-flex items-center gap-1 tabular-nums">
          <MessageSquare className="size-3.5" aria-hidden />
          {task.comments_count}
          <span className="sr-only">
            {t('tasks.commentsCount', { count: task.comments_count })}
          </span>
        </span>
      ) : null}
    </span>
  );
}
