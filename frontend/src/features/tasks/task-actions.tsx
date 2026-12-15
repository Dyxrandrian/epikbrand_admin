import { useState } from 'react';
import { Archive, ArchiveRestore, Copy, MoreHorizontal, Pencil } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore, useCan } from '@/features/auth';
import { TaskFormDialog } from './task-form-dialog';
import { useArchiveTask, useDuplicateTask, type Task } from './tasks-api';

/** Droits sur une tâche : admin et manager tout ; un collaborateur, statut et description de ses tâches. */
export function useTaskRights(task: Task | undefined) {
  const privileged = useCan('tasks.manage');
  const me = useAuthStore((state) => state.profile?.id);
  const assigned = Boolean(me && task?.assignees.some((person) => person.id === me));
  const active = Boolean(task && !task.archived_at);
  return {
    privileged,
    assigned,
    /** Statut (y compris par glisser-déposer) et description. */
    canWork: active && (privileged || assigned),
    /** Titre, priorité, dates, responsables, étiquettes, sous-tâches. */
    canManage: active && privileged,
  };
}

export function TaskActions({
  task,
  onOpen,
}: {
  task: Task;
  /** Ouvre une tâche dans le panneau (la copie, après duplication). */
  onOpen?: (id: string) => void;
}) {
  const { t } = useTranslation();
  const rights = useTaskRights(task);
  const duplicate = useDuplicateTask();
  const archive = useArchiveTask();
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const archived = Boolean(task.archived_at);

  if (!rights.privileged && !rights.canWork) return null;

  const runDuplicate = async () => {
    try {
      const copy = await duplicate.mutateAsync({ id: task.id });
      toast.success(t('tasks.duplicated', { title: copy.title }), {
        action: onOpen ? { label: t('tasks.open'), onClick: () => onOpen(copy.id) } : undefined,
      });
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={t('tasks.actionsFor', { title: task.title })}
          >
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {rights.canWork ? (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              {t('tasks.edit')}
            </DropdownMenuItem>
          ) : null}
          {rights.privileged && !archived ? (
            <DropdownMenuItem disabled={duplicate.isPending} onSelect={() => void runDuplicate()}>
              <Copy />
              {t('tasks.duplicate')}
            </DropdownMenuItem>
          ) : null}
          {rights.privileged ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                {archived ? <ArchiveRestore /> : <Archive />}
                {archived ? t('tasks.restore') : t('tasks.archive')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <TaskFormDialog
        mode="edit"
        task={task}
        limited={!rights.privileged}
        open={editOpen}
        onOpenChange={setEditOpen}
      />
      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={
          archived
            ? t('tasks.restoreTitle', { title: task.title })
            : t('tasks.archiveTitle', { title: task.title })
        }
        description={archived ? t('tasks.restoreDescription') : t('tasks.archiveDescription')}
        confirmLabel={archived ? t('tasks.restore') : t('tasks.archive')}
        onConfirm={async () => {
          await archive.mutateAsync({ id: task.id, archive: !archived });
          toast.success(
            archived
              ? t('tasks.restored', { title: task.title })
              : t('tasks.archived', { title: task.title }),
          );
        }}
      />
    </>
  );
}
