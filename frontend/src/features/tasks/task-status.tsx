import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { StatusDot, TaskStatusBadge } from './task-badges';
import {
  isTaskStatus,
  TASK_STATUSES,
  useInvalidateTasks,
  useUpdateTask,
  type Task,
  type TaskStatus,
} from './tasks-api';

/** Changement de statut (PATCH avec version) ; un conflit relit la tâche et le dit. */
export function useChangeTaskStatus() {
  const { t } = useTranslation();
  const update = useUpdateTask();
  const invalidate = useInvalidateTasks();
  const change = async (task: Task, status: TaskStatus) => {
    if (task.status === status) return;
    try {
      await update.mutateAsync({ id: task.id, body: { version: task.version, status } });
      toast.success(
        t('tasks.statusChanged', {
          title: task.title,
          status: t(`tasks.status.${status}` as const),
        }),
      );
    } catch (error) {
      if (isApiError(error) && error.is('VERSION_CONFLICT')) {
        invalidate();
        toast.error(t('tasks.versionConflict'));
        return;
      }
      toast.error(errorMessage(error, t));
    }
  };
  return { change, pending: update.isPending };
}

export function TaskStatusSelect({ task, disabled }: { task: Task; disabled?: boolean }) {
  const { t } = useTranslation();
  const { change, pending } = useChangeTaskStatus();
  if (disabled) return <TaskStatusBadge status={task.status} />;
  return (
    <Select
      value={task.status}
      disabled={pending}
      onValueChange={(value) => isTaskStatus(value) && void change(task, value)}
    >
      <SelectTrigger
        size="sm"
        aria-label={t('tasks.changeStatus', { title: task.title })}
        className="min-w-36"
      >
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {TASK_STATUSES.map((status) => (
          <SelectItem key={status} value={status}>
            <StatusDot status={status} />
            {t(`tasks.status.${status}` as const)}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
