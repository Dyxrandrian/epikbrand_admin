import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import type { RowSelectionState } from '@tanstack/react-table';
import { Archive, CheckSquare, ChevronDown, Tag, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DataTable } from '@/components/data/data-table';
import { selectedIds, selectionColumn, SelectionBar } from '@/components/data/selection';
import type { DataColumn } from '@/components/data/table-features';
import { EmptyState } from '@/components/states/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { errorMessage } from '@/api/error-message';
import { useCan } from '@/features/auth';
import { cn } from '@/lib/utils';
import { TaskActions } from './task-actions';
import {
  AssigneeStack,
  LabelChip,
  StatusDot,
  TaskMeta,
  TaskPriorityBadge,
  TaskStatusBadge,
} from './task-badges';
import { PeopleList, PeoplePicker } from './task-pickers';
import {
  TASK_STATUSES,
  useBulkTasks,
  useLabels,
  useTasksList,
  type BulkTasksInput,
  type Task,
  type TaskPerson,
  type TasksListParams,
} from './tasks-api';

export function TaskListView({
  params,
  sort,
  filtersActive,
  toolbar,
  onSortChange,
  onPageChange,
  onPerPageChange,
  onResetFilters,
  onOpenTask,
}: {
  params: Omit<TasksListParams, 'per_page'> & { per_page?: number };
  sort: string | undefined;
  filtersActive: boolean;
  toolbar: React.ReactNode;
  onSortChange: (sort: string | undefined) => void;
  onPageChange: (page: number) => void;
  onPerPageChange: (perPage: number) => void;
  onResetFilters: () => void;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const privileged = useCan('tasks.manage');
  const tasks = useTasksList(params);
  const [selection, setSelection] = useState<RowSelectionState>({});

  const columns = useMemo<DataColumn<Task>[]>(
    () => [
      ...(privileged
        ? [
            selectionColumn<Task>({
              selectPage: t('tasks.list.selectPage'),
              selectRow: (task) => t('tasks.list.selectRow', { title: task.title }),
            }),
          ]
        : []),
      {
        id: 'title',
        enableSorting: true,
        enableHiding: false,
        header: t('tasks.fields.title'),
        meta: { label: t('tasks.fields.title') },
        cell: ({ row }) => (
          <span className="flex min-w-48 flex-col gap-1">
            <span className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenTask(row.original.id)}
                className={cn(
                  'rounded-sm text-left font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
                  row.original.status === 'done'
                    ? 'text-muted-foreground line-through'
                    : 'text-foreground',
                )}
              >
                {row.original.title}
              </button>
              {row.original.archived_at ? (
                <Badge variant="outline" className="text-muted-foreground">
                  {t('tasks.archivedBadge')}
                </Badge>
              ) : null}
            </span>
            {row.original.labels.length > 0 ? (
              <span className="flex flex-wrap gap-1">
                {row.original.labels.map((label) => (
                  <LabelChip key={label.id} label={label} className="py-0" />
                ))}
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'project',
        header: t('tasks.fields.project'),
        meta: { label: t('tasks.fields.project') },
        cell: ({ row }) =>
          row.original.project ? (
            <Link
              to="/projects/$projectId"
              params={{ projectId: row.original.project.id }}
              className="text-muted-foreground hover:text-foreground hover:underline"
            >
              {row.original.project.title}
            </Link>
          ) : null,
      },
      {
        id: 'status',
        enableSorting: true,
        header: t('tasks.fields.status'),
        meta: { label: t('tasks.fields.status') },
        cell: ({ row }) => <TaskStatusBadge status={row.original.status} />,
      },
      {
        id: 'priority',
        enableSorting: true,
        header: t('tasks.fields.priority'),
        meta: { label: t('tasks.fields.priority') },
        cell: ({ row }) => <TaskPriorityBadge priority={row.original.priority} />,
      },
      {
        id: 'assignees',
        header: t('tasks.fields.assignees'),
        meta: { label: t('tasks.fields.assignees') },
        cell: ({ row }) => <AssigneeStack people={row.original.assignees} />,
      },
      {
        id: 'end_date',
        enableSorting: true,
        header: t('tasks.fields.endDate'),
        meta: { label: t('tasks.fields.endDate'), className: 'whitespace-nowrap' },
        cell: ({ row }) => <TaskMeta task={row.original} />,
      },
      {
        id: 'actions',
        enableHiding: false,
        header: () => <span className="sr-only">{t('tasks.actions')}</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => <TaskActions task={row.original} onOpen={onOpenTask} />,
      },
    ],
    [t, privileged, onOpenTask],
  );

  return (
    <div className="space-y-3">
      {privileged ? <BulkActions selection={selection} onDone={() => setSelection({})} /> : null}
      <DataTable
        tableId="tasks"
        columns={columns}
        data={tasks.data?.items}
        getRowId={(task) => task.id}
        meta={tasks.data?.meta}
        status={tasks.status}
        error={tasks.error}
        onRetry={() => void tasks.refetch()}
        isFetching={tasks.isFetching && tasks.isPlaceholderData}
        sort={sort}
        onSortChange={onSortChange}
        onPageChange={onPageChange}
        onPerPageChange={onPerPageChange}
        rowSelection={privileged ? selection : undefined}
        onRowSelectionChange={privileged ? setSelection : undefined}
        toolbar={toolbar}
        empty={
          <EmptyState
            icon={CheckSquare}
            title={filtersActive ? t('tasks.list.emptyFiltered') : t('tasks.list.empty')}
            description={
              filtersActive ? t('tasks.list.emptyFilteredHint') : t('tasks.list.emptyHint')
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={onResetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : undefined
            }
          />
        }
      />
    </div>
  );
}

/** Actions groupées (admin, manager) : statut, responsables, étiquettes, archivage. */
function BulkActions({ selection, onDone }: { selection: RowSelectionState; onDone: () => void }) {
  const { t } = useTranslation();
  const bulk = useBulkTasks();
  const labels = useLabels();
  const [assignOpen, setAssignOpen] = useState(false);
  const [people, setPeople] = useState<TaskPerson[]>([]);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const ids = selectedIds(selection);
  const count = ids.length;

  const run = async (body: Omit<BulkTasksInput, 'task_ids'>) => {
    const result = await bulk.mutateAsync({ ...body, task_ids: ids });
    toast.success(t('tasks.bulk.done', { count: result.affected }));
    onDone();
  };
  const runSafely = async (body: Omit<BulkTasksInput, 'task_ids'>) => {
    try {
      await run(body);
    } catch (error) {
      toast.error(errorMessage(error, t));
    }
  };

  return (
    <>
      <SelectionBar selection={selection} onClear={onDone}>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={bulk.isPending}>
              {t('tasks.bulk.status')}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {TASK_STATUSES.map((status) => (
              <DropdownMenuItem
                key={status}
                onSelect={() => void runSafely({ action: 'status', status })}
              >
                <StatusDot status={status} />
                {t(`tasks.status.${status}` as const)}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          size="sm"
          disabled={bulk.isPending}
          onClick={() => {
            setPeople([]);
            setAssignOpen(true);
          }}
        >
          <Users />
          {t('tasks.bulk.assign')}
        </Button>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="sm" disabled={bulk.isPending}>
              <Tag />
              {t('tasks.bulk.labels')}
              <ChevronDown />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start">
            {(labels.data ?? []).length === 0 ? (
              <DropdownMenuLabel className="font-normal text-muted-foreground">
                {t('tasks.pickers.noLabels')}
              </DropdownMenuLabel>
            ) : (
              (['add_labels', 'remove_labels'] as const).map((action) => (
                <DropdownMenuSub key={action}>
                  <DropdownMenuSubTrigger>
                    {action === 'add_labels'
                      ? t('tasks.bulk.addLabel')
                      : t('tasks.bulk.removeLabel')}
                  </DropdownMenuSubTrigger>
                  <DropdownMenuSubContent>
                    {(labels.data ?? []).map((label) =>
                      label.id ? (
                        <DropdownMenuItem
                          key={label.id}
                          onSelect={() => void runSafely({ action, label_ids: [label.id ?? ''] })}
                        >
                          <LabelChip
                            label={{
                              id: label.id,
                              name: label.name ?? '',
                              color: label.color ?? '',
                            }}
                            className="border-transparent px-0"
                          />
                        </DropdownMenuItem>
                      ) : null,
                    )}
                  </DropdownMenuSubContent>
                </DropdownMenuSub>
              ))
            )}
          </DropdownMenuContent>
        </DropdownMenu>
        <Button
          variant="outline"
          size="sm"
          disabled={bulk.isPending}
          onClick={() => setArchiveOpen(true)}
        >
          <Archive />
          {t('tasks.archive')}
        </Button>
      </SelectionBar>

      <Dialog open={assignOpen} onOpenChange={setAssignOpen}>
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle>{t('tasks.bulk.assignTitle', { count })}</DialogTitle>
            <DialogDescription>{t('tasks.bulk.assignDescription')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-3">
            <PeopleList
              people={people}
              onRemove={(person) => setPeople(people.filter((p) => p.id !== person.id))}
              removeLabel={(person) => t('tasks.removeAssignee', { name: person.name })}
            />
            <PeoplePicker value={people} onChange={setPeople} />
          </div>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setAssignOpen(false)}
              disabled={bulk.isPending}
            >
              {t('actions.cancel')}
            </Button>
            <Button
              disabled={bulk.isPending}
              onClick={() =>
                void run({ action: 'assign', assignee_ids: people.map((p) => p.id) }).then(
                  () => setAssignOpen(false),
                  (error: unknown) => toast.error(errorMessage(error, t)),
                )
              }
            >
              {bulk.isPending
                ? t('actions.working')
                : people.length === 0
                  ? t('tasks.bulk.unassign')
                  : t('tasks.bulk.assignConfirm')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={t('tasks.bulk.archiveTitle', { count })}
        description={t('tasks.archiveDescription')}
        confirmLabel={t('tasks.archive')}
        onConfirm={() => run({ action: 'archive' })}
      />
    </>
  );
}
