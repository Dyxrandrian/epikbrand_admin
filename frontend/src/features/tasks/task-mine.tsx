import { CheckCircle2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { Section } from '@/components/section';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import { cn } from '@/lib/utils';
import { useTaskRights } from './task-actions';
import { LabelChip, TaskMeta, TaskPriorityBadge } from './task-badges';
import { useChangeTaskStatus } from './task-status';
import { MINE_GROUPS, useMyTasks, type Task } from './tasks-api';

/** « Mes tâches » : celles dont je suis responsable, groupées par échéance (jours de l'entreprise). */
export function MyTasksView({
  includeDone,
  onIncludeDoneChange,
  onOpenTask,
}: {
  includeDone: boolean;
  onIncludeDoneChange: (value: boolean) => void;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const mine = useMyTasks(includeDone);
  const groups = mine.data?.groups;
  const total = groups ? MINE_GROUPS.reduce((sum, key) => sum + groups[key].length, 0) : 0;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2">
        <Checkbox
          id="mine-done"
          checked={includeDone}
          onCheckedChange={(checked) => onIncludeDoneChange(checked === true)}
        />
        <Label htmlFor="mine-done">{t('tasks.mine.includeDone')}</Label>
      </div>
      {mine.isPending ? <LoadingState rows={6} /> : null}
      {mine.isError ? <ErrorState error={mine.error} onRetry={() => void mine.refetch()} /> : null}
      {groups && total === 0 ? (
        <EmptyState
          icon={CheckCircle2}
          title={t('tasks.mine.empty')}
          description={t('tasks.mine.emptyHint')}
        />
      ) : null}
      {groups
        ? MINE_GROUPS.map((key) =>
            groups[key].length > 0 ? (
              <Section
                key={key}
                title={`${t(`tasks.mine.groups.${key}` as const)} · ${groups[key].length}`}
              >
                <ul className="divide-y divide-border" aria-busy={mine.isFetching}>
                  {groups[key].map((task) => (
                    <MineRow key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
                  ))}
                </ul>
              </Section>
            ) : null,
          )
        : null}
    </div>
  );
}

function MineRow({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const { t } = useTranslation();
  const rights = useTaskRights(task);
  const { change, pending } = useChangeTaskStatus();
  const isDone = task.status === 'done';

  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
      <Checkbox
        checked={isDone}
        disabled={!rights.canWork || pending}
        aria-label={
          isDone
            ? t('tasks.subtasks.reopen', { title: task.title })
            : t('tasks.subtasks.complete', { title: task.title })
        }
        onCheckedChange={(checked) => void change(task, checked === true ? 'done' : 'todo')}
      />
      <div className="min-w-0 flex-1">
        <button
          type="button"
          onClick={onOpen}
          className={cn(
            'block max-w-full truncate rounded-sm text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
            isDone ? 'text-muted-foreground line-through' : 'text-foreground',
          )}
        >
          {task.title}
        </button>
        {task.project ? (
          <p className="truncate text-xs text-muted-foreground">{task.project.title}</p>
        ) : null}
      </div>
      {task.labels.slice(0, 2).map((label) => (
        <LabelChip key={label.id} label={label} />
      ))}
      <TaskPriorityBadge priority={task.priority} quiet />
      <TaskMeta task={task} />
    </li>
  );
}
