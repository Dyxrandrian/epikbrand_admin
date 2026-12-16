import { useState, type FormEvent, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { CornerLeftUp, FolderKanban, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { DetailList } from '@/components/data/preview-panel';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { AttachmentsPanel } from '@/features/files';
import { FavoriteButton } from '@/features/shortcuts';
import { EMPTY_VALUE, formatDate, formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import { TaskActions, useTaskRights } from './task-actions';
import { LabelChip, TaskMeta, TaskPriorityBadge } from './task-badges';
import { TaskComments } from './task-comments';
import { LabelsPicker, PeopleList, PeoplePicker } from './task-pickers';
import { TaskStatusSelect, useChangeTaskStatus } from './task-status';
import {
  useAddAssignees,
  useCreateTask,
  useRemoveAssignee,
  useSetTaskLabels,
  useTask,
  type Task,
  type TaskDetail,
  type TaskPerson,
} from './tasks-api';

/**
 * Panneau de détail d'une tâche, ouvert par-dessus la vue courante (liste, Kanban, calendrier) :
 * statut, responsables, étiquettes, sous-tâches, fichiers et commentaires.
 */
export function TaskDetailSheet({
  taskId,
  onOpenChange,
  onOpenTask,
}: {
  taskId: string | null;
  onOpenChange: (open: boolean) => void;
  /** Ouvre une autre tâche (sous-tâche, parent, copie). */
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const task = useTask(taskId);

  return (
    <Sheet open={taskId !== null} onOpenChange={onOpenChange}>
      <SheetContent className="w-full gap-0 overflow-y-auto data-[side=right]:sm:max-w-2xl">
        {task.data ? (
          <TaskDetailBody task={task.data} onOpenTask={onOpenTask} />
        ) : (
          <SheetHeader>
            <SheetTitle>{t('tasks.sheet')}</SheetTitle>
            <SheetDescription className="sr-only">{t('tasks.sheet')}</SheetDescription>
          </SheetHeader>
        )}
        <div className="px-4 pb-4">
          {task.isPending && taskId ? <LoadingState rows={6} /> : null}
          {task.isError ? (
            <ErrorState error={task.error} onRetry={() => void task.refetch()} />
          ) : null}
        </div>
      </SheetContent>
    </Sheet>
  );
}

function Block({
  title,
  actions,
  children,
}: {
  title: string;
  actions?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold text-foreground">{title}</h3>
        {actions}
      </div>
      {children}
    </section>
  );
}

function TaskDetailBody({
  task,
  onOpenTask,
}: {
  task: TaskDetail;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const rights = useTaskRights(task);
  const isSubtask = Boolean(task.parent_task_id);

  return (
    <>
      <SheetHeader className="gap-2 border-b border-border pr-12">
        {task.parent_task_id ? (
          <Button
            variant="link"
            size="sm"
            className="h-auto self-start p-0 text-muted-foreground"
            onClick={() => onOpenTask(task.parent_task_id ?? '')}
          >
            <CornerLeftUp />
            {t('tasks.backToParent')}
          </Button>
        ) : null}
        <div className="flex items-start gap-2">
          <SheetTitle className="flex-1 text-lg leading-snug">{task.title}</SheetTitle>
          {task.id ? <FavoriteButton type="task" id={task.id} /> : null}
          <TaskActions task={task} onOpen={onOpenTask} />
        </div>
        <SheetDescription asChild>
          <div className="flex flex-wrap items-center gap-2">
            {task.project ? (
              <Link
                to="/projects/$projectId"
                params={{ projectId: task.project.id }}
                className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground hover:underline"
              >
                <FolderKanban className="size-4" aria-hidden />
                {task.project.title}
              </Link>
            ) : null}
            <TaskPriorityBadge priority={task.priority} />
            {task.archived_at ? (
              <span className="text-xs text-muted-foreground">
                {t('tasks.archivedNotice', { date: formatDate(task.archived_at) })}
              </span>
            ) : null}
          </div>
        </SheetDescription>
      </SheetHeader>

      <div className="space-y-6 p-4">
        <div className="flex flex-wrap items-center gap-3">
          <TaskStatusSelect task={task} disabled={!rights.canWork} />
          <TaskMeta task={task} />
        </div>

        <DetailList
          items={[
            {
              label: t('tasks.fields.startDate'),
              value: task.start_date ? formatDate(task.start_date) : EMPTY_VALUE,
            },
            {
              label: t('tasks.fields.endDate'),
              value: task.end_date ? (
                <span className={cn(task.is_overdue && 'font-medium text-destructive')}>
                  {formatDate(task.end_date)}
                  {task.is_overdue ? ` · ${t('tasks.overdue')}` : ''}
                </span>
              ) : (
                EMPTY_VALUE
              ),
            },
            ...(task.completed_at
              ? [{ label: t('tasks.fields.completedAt'), value: formatDateTime(task.completed_at) }]
              : []),
          ]}
        />

        <Block title={t('tasks.fields.description')}>
          {task.description ? (
            <p className="text-sm whitespace-pre-line text-foreground">{task.description}</p>
          ) : (
            <p className="text-sm text-muted-foreground">{t('tasks.noDescription')}</p>
          )}
        </Block>

        <AssigneesBlock task={task} canManage={rights.canManage} />
        <LabelsBlock task={task} canManage={rights.canManage} />
        {isSubtask ? null : (
          <SubtasksBlock task={task} canManage={rights.canManage} onOpenTask={onOpenTask} />
        )}

        <AttachmentsPanel parent={{ kind: 'task', id: task.id }} canUpload={!task.archived_at} />
        <TaskComments taskId={task.id} canComment={!task.archived_at} />
      </div>
    </>
  );
}

function AssigneesBlock({ task, canManage }: { task: Task; canManage: boolean }) {
  const { t } = useTranslation();
  const add = useAddAssignees();
  const remove = useRemoveAssignee();

  const onChange = async (next: TaskPerson[]) => {
    const before = new Set(task.assignees.map((person) => person.id));
    const after = new Set(next.map((person) => person.id));
    const added = next.filter((person) => !before.has(person.id)).map((person) => person.id);
    const removed = task.assignees.filter((person) => !after.has(person.id));
    try {
      if (added.length) await add.mutateAsync({ id: task.id, userIds: added });
      for (const person of removed) await remove.mutateAsync({ id: task.id, userId: person.id });
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <Block
      title={t('tasks.fields.assignees')}
      actions={
        canManage ? (
          <PeoplePicker
            value={task.assignees}
            onChange={(next) => void onChange(next)}
            disabled={add.isPending || remove.isPending}
          />
        ) : null
      }
    >
      {task.assignees.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('tasks.noAssignee')}</p>
      ) : (
        <PeopleList
          people={task.assignees}
          onRemove={
            canManage
              ? (person) => void onChange(task.assignees.filter((p) => p.id !== person.id))
              : undefined
          }
          removeLabel={(person) => t('tasks.removeAssignee', { name: person.name })}
        />
      )}
    </Block>
  );
}

function LabelsBlock({ task, canManage }: { task: Task; canManage: boolean }) {
  const { t } = useTranslation();
  const setLabels = useSetTaskLabels();

  const onChange = async (ids: string[]) => {
    try {
      await setLabels.mutateAsync({ id: task.id, labelIds: ids });
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <Block
      title={t('tasks.fields.labels')}
      actions={
        canManage ? (
          <LabelsPicker
            value={task.labels.map((label) => label.id)}
            onChange={(ids) => void onChange(ids)}
            disabled={setLabels.isPending}
          />
        ) : null
      }
    >
      {task.labels.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('tasks.noLabel')}</p>
      ) : (
        <div className="flex flex-wrap gap-1.5">
          {task.labels.map((label) => (
            <LabelChip key={label.id} label={label} />
          ))}
        </div>
      )}
    </Block>
  );
}

function SubtasksBlock({
  task,
  canManage,
  onOpenTask,
}: {
  task: TaskDetail;
  canManage: boolean;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateTask();
  const [title, setTitle] = useState('');
  const subtasks = task.subtasks;
  const done = subtasks.filter((subtask) => subtask.status === 'done').length;

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    const value = title.trim();
    if (!value) return;
    try {
      await create.mutateAsync({
        project_id: task.project_id,
        parent_task_id: task.id,
        title: value,
      });
      setTitle('');
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <Block
      title={t('tasks.subtasks.title')}
      actions={
        subtasks.length > 0 ? (
          <span className="text-xs text-muted-foreground tabular-nums">
            {t('tasks.subtasksCount', { done, total: subtasks.length })}
          </span>
        ) : null
      }
    >
      {subtasks.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('tasks.subtasks.empty')}</p>
      ) : (
        <ul className="divide-y divide-border rounded-md border border-border">
          {subtasks.map((subtask) => (
            <SubtaskRow key={subtask.id} subtask={subtask} onOpen={() => onOpenTask(subtask.id)} />
          ))}
        </ul>
      )}
      {canManage ? (
        <form onSubmit={(event) => void submit(event)} className="flex gap-2">
          <Input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            maxLength={150}
            placeholder={t('tasks.subtasks.placeholder')}
            aria-label={t('tasks.subtasks.add')}
          />
          <Button type="submit" variant="outline" disabled={create.isPending || !title.trim()}>
            <Plus />
            {t('tasks.subtasks.add')}
          </Button>
        </form>
      ) : null}
    </Block>
  );
}

function SubtaskRow({ subtask, onOpen }: { subtask: Task; onOpen: () => void }) {
  const { t } = useTranslation();
  const rights = useTaskRights(subtask);
  const { change, pending } = useChangeTaskStatus();
  const isDone = subtask.status === 'done';

  return (
    <li className="flex items-center gap-3 px-3 py-2">
      <Checkbox
        checked={isDone}
        disabled={!rights.canWork || pending}
        aria-label={
          isDone
            ? t('tasks.subtasks.reopen', { title: subtask.title })
            : t('tasks.subtasks.complete', { title: subtask.title })
        }
        onCheckedChange={(checked) => void change(subtask, checked === true ? 'done' : 'todo')}
      />
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'min-w-0 flex-1 truncate rounded-sm text-left text-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
          isDone ? 'text-muted-foreground line-through' : 'text-foreground',
        )}
      >
        {subtask.title}
      </button>
      <TaskMeta task={subtask} />
      {subtask.assignees.length > 0 ? (
        <span className="hidden text-xs text-muted-foreground sm:inline">
          {subtask.assignees.map((person) => person.name).join(', ')}
        </span>
      ) : null}
    </li>
  );
}
