import { useId, useRef, useState, type KeyboardEvent } from 'react';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { MessageSquare, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTablePagination } from '@/components/data/data-table-pagination';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import { useAuthStore, useCan } from '@/features/auth';
import { formatDateTime, formatRelative } from '@/lib/format';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import { cn } from '@/lib/utils';
import { PersonAvatar } from './task-badges';
import {
  searchPeople,
  useAddComment,
  useDeleteComment,
  useTaskComments,
  useUpdateComment,
  type TaskComment,
  type TaskPerson,
} from './tasks-api';

const MAX_LENGTH = 5000;
/** `@` en début de mot, suivi de ce qui est en cours de frappe (pas d'espace). */
const MENTION_TOKEN = /(?:^|\s)@([^\s@]{0,40})$/u;

/** Mentions encore présentes dans le texte : une mention effacée ne notifie personne. */
function keptMentions(text: string, people: TaskPerson[]): string[] {
  return [...new Set(people.filter((p) => text.includes(`@${p.name}`)).map((p) => p.id))];
}

export function TaskComments({ taskId, canComment }: { taskId: string; canComment: boolean }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const comments = useTaskComments(taskId, page);
  const items = comments.data?.items ?? [];

  return (
    <Section title={t('tasks.comments.title')}>
      {comments.isPending ? <LoadingState rows={3} /> : null}
      {comments.isError ? (
        <ErrorState error={comments.error} onRetry={() => void comments.refetch()} />
      ) : null}
      {comments.isSuccess && items.length === 0 ? (
        <EmptyState icon={MessageSquare} title={t('tasks.comments.empty')} />
      ) : null}
      {items.length > 0 ? (
        <ol className="space-y-4" aria-busy={comments.isFetching}>
          {items.map((comment) => (
            <CommentItem key={comment.id} taskId={taskId} comment={comment} />
          ))}
        </ol>
      ) : null}
      {comments.data && (comments.data.meta.total_pages ?? 1) > 1 ? (
        <DataTablePagination meta={comments.data.meta} onPageChange={setPage} />
      ) : null}
      {canComment ? <CommentComposer taskId={taskId} /> : null}
    </Section>
  );
}

function CommentItem({ taskId, comment }: { taskId: string; comment: TaskComment }) {
  const { t } = useTranslation();
  const me = useAuthStore((state) => state.profile?.id);
  const isAdmin = useCan('task_comments.any');
  const remove = useDeleteComment();
  const [editing, setEditing] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const author = comment.author;
  const mine = Boolean(me) && comment.user_id === me;
  const name = author?.name ?? t('tasks.comments.deletedAuthor');

  return (
    <li className="flex gap-3">
      {author ? (
        <PersonAvatar person={author} size="default" />
      ) : (
        <span className="size-8 shrink-0 rounded-full bg-muted" aria-hidden />
      )}
      <div className="min-w-0 flex-1 space-y-1">
        <p className="flex flex-wrap items-baseline gap-x-2 text-sm">
          <span className="font-medium text-foreground">{name}</span>
          <time
            dateTime={comment.created_at}
            title={formatDateTime(comment.created_at)}
            className="text-xs text-muted-foreground"
          >
            {formatRelative(comment.created_at)}
          </time>
          {comment.is_edited ? (
            <span className="text-xs text-muted-foreground">{t('tasks.comments.edited')}</span>
          ) : null}
          {mine || isAdmin ? (
            <span className="ml-auto flex gap-1">
              {mine && !editing ? (
                <Button
                  variant="ghost"
                  size="icon-xs"
                  aria-label={t('tasks.comments.edit')}
                  onClick={() => setEditing(true)}
                >
                  <Pencil />
                </Button>
              ) : null}
              <Button
                variant="ghost"
                size="icon-xs"
                aria-label={t('tasks.comments.delete')}
                onClick={() => setConfirmDelete(true)}
              >
                <Trash2 />
              </Button>
            </span>
          ) : null}
        </p>
        {editing ? (
          <CommentComposer taskId={taskId} comment={comment} onDone={() => setEditing(false)} />
        ) : (
          <p className="text-sm break-words whitespace-pre-line text-foreground">
            {comment.content}
          </p>
        )}
      </div>
      <ConfirmDialog
        open={confirmDelete}
        onOpenChange={setConfirmDelete}
        title={t('tasks.comments.deleteTitle', { name })}
        description={t('tasks.comments.deleteDescription')}
        confirmLabel={t('tasks.comments.delete')}
        tone="destructive"
        onConfirm={async () => {
          await remove.mutateAsync(comment.id ?? '');
          toast.success(t('tasks.comments.deleted'));
        }}
      />
    </li>
  );
}

/**
 * Saisie d'un commentaire. Taper `@` propose les personnes (recherche serveur) ; la personne
 * choisie est insérée en `@Nom` et notifiée à l'envoi si la mention est toujours dans le texte.
 */
function CommentComposer({
  taskId,
  comment,
  onDone,
}: {
  taskId: string;
  comment?: TaskComment;
  onDone?: () => void;
}) {
  const { t } = useTranslation();
  const add = useAddComment(taskId);
  const update = useUpdateComment(taskId);
  const listId = useId();
  const textarea = useRef<HTMLTextAreaElement>(null);
  const [text, setText] = useState(comment?.content ?? '');
  const [mentioned, setMentioned] = useState<TaskPerson[]>([]);
  const [token, setToken] = useState<string | null>(null);
  const [active, setActive] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const debounced = useDebouncedValue(token ?? '', 200);
  const suggestions = useQuery({
    queryKey: ['picker', 'users', 'mention', debounced],
    queryFn: () => searchPeople(debounced),
    enabled: token !== null,
    placeholderData: keepPreviousData,
  });
  const options = token === null ? [] : (suggestions.data ?? []);
  const open = options.length > 0;
  const pending = add.isPending || update.isPending;

  const readToken = (value: string, caret: number) => {
    const match = MENTION_TOKEN.exec(value.slice(0, caret));
    setToken(match ? (match[1] ?? '') : null);
    setActive(0);
  };

  const pick = (person: TaskPerson) => {
    const element = textarea.current;
    const caret = element?.selectionStart ?? text.length;
    const before = text.slice(0, caret).replace(/@[^\s@]*$/u, `@${person.name} `);
    const next = before + text.slice(caret);
    setText(next);
    setMentioned((list) => (list.some((p) => p.id === person.id) ? list : [...list, person]));
    setToken(null);
    requestAnimationFrame(() => {
      element?.focus();
      element?.setSelectionRange(before.length, before.length);
    });
  };

  const submit = async () => {
    const content = text.trim();
    if (!content || pending) return;
    setError(null);
    const kept = keptMentions(content, mentioned);
    // En modification, la liste envoyée remplace l'ancienne : les mentions d'origine sont gardées.
    const body = {
      content,
      mentioned_user_ids: [...new Set([...(comment?.mentioned_user_ids ?? []), ...kept])],
    };
    try {
      if (comment?.id) {
        await update.mutateAsync({ id: comment.id, body });
        onDone?.();
      } else {
        await add.mutateAsync(body);
        setText('');
        setMentioned([]);
      }
    } catch (failure) {
      setError(errorMessage(failure, t));
    }
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (open) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        const step = event.key === 'ArrowDown' ? 1 : -1;
        setActive((index) => (index + step + options.length) % options.length);
        return;
      }
      if (event.key === 'Enter' || event.key === 'Tab') {
        const person = options[active];
        if (person) {
          event.preventDefault();
          pick(person);
          return;
        }
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        setToken(null);
        return;
      }
    }
    if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
      event.preventDefault();
      void submit();
    }
    if (event.key === 'Escape' && onDone) onDone();
  };

  return (
    <div className="space-y-2">
      <div className="relative">
        <Textarea
          ref={textarea}
          value={text}
          rows={comment ? 3 : 2}
          maxLength={MAX_LENGTH}
          placeholder={t('tasks.comments.placeholder')}
          aria-label={comment ? t('tasks.comments.edit') : t('tasks.comments.add')}
          aria-describedby={open ? listId : undefined}
          onChange={(event) => {
            setText(event.target.value);
            readToken(event.target.value, event.target.selectionStart);
          }}
          onClick={(event) => readToken(text, event.currentTarget.selectionStart)}
          onBlur={() => setToken(null)}
          onKeyDown={onKeyDown}
        />
        {open ? (
          <div
            id={listId}
            className="absolute top-full left-0 z-20 mt-1 w-64 rounded-md border border-border bg-popover p-1 shadow-md"
          >
            {/* Annonce du choix courant : la liste se pilote depuis le champ (flèches, Entrée, Échap). */}
            <p aria-live="polite" className="sr-only">
              {t('tasks.comments.mentionActive', {
                name: options[active]?.name ?? '',
                count: options.length,
              })}
            </p>
            <ul aria-label={t('tasks.comments.mentionList')} className="max-h-56 overflow-y-auto">
              {options.map((person, index) => (
                <li key={person.id}>
                  <button
                    type="button"
                    tabIndex={-1}
                    // mousedown : le choix passe avant la perte de focus du champ.
                    onMouseDown={(event) => event.preventDefault()}
                    onClick={() => pick(person)}
                    className={cn(
                      'flex w-full items-center gap-2 rounded-sm px-2 py-1.5 text-left text-sm',
                      index === active && 'bg-accent text-accent-foreground',
                    )}
                  >
                    <PersonAvatar person={person} />
                    <span className="truncate">{person.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
      {error ? (
        <p role="alert" className="text-xs text-destructive">
          {error}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-2">
        <p className="mr-auto text-xs text-muted-foreground">{t('tasks.comments.hint')}</p>
        {onDone ? (
          <Button type="button" variant="ghost" size="sm" onClick={onDone} disabled={pending}>
            {t('actions.cancel')}
          </Button>
        ) : null}
        <Button
          type="button"
          size="sm"
          onClick={() => void submit()}
          disabled={pending || !text.trim()}
        >
          {pending ? t('actions.working') : comment ? t('actions.save') : t('tasks.comments.send')}
        </Button>
      </div>
    </div>
  );
}
