import { useState } from 'react';
import {
  DndContext,
  DragOverlay,
  KeyboardSensor,
  PointerSensor,
  closestCorners,
  useDroppable,
  useSensor,
  useSensors,
  type Announcements,
  type DragEndEvent,
  type DragOverEvent,
  type DragStartEvent,
  type UniqueIdentifier,
} from '@dnd-kit/core';
import {
  SortableContext,
  arrayMove,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { GripVertical, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useTaskRights } from './task-actions';
import { AssigneeStack, LabelChip, StatusDot, TaskMeta, TaskPriorityBadge } from './task-badges';
import { TaskFormDialog } from './task-form-dialog';
import {
  isTaskStatus,
  TASK_STATUSES,
  useMoveTask,
  useTaskKanban,
  type KanbanParams,
  type Task,
  type TaskKanban,
  type TaskStatus,
} from './tasks-api';

type Columns = Record<TaskStatus, Task[]>;

const COLUMN_PREFIX = 'column:';

function toColumns(board: TaskKanban): Columns {
  const columns: Columns = { todo: [], in_progress: [], review: [], done: [] };
  for (const column of board.columns) {
    if (isTaskStatus(column.status)) columns[column.status] = column.tasks;
  }
  return columns;
}

function toBoard(board: TaskKanban, columns: Columns): TaskKanban {
  return {
    ...board,
    columns: TASK_STATUSES.map((status) => ({
      status,
      count: columns[status].length,
      tasks: columns[status],
    })),
  };
}

/** Colonne d'une carte, ou colonne visée directement (zone vide). */
function findColumn(columns: Columns, id: UniqueIdentifier): TaskStatus | null {
  const key = String(id);
  if (key.startsWith(COLUMN_PREFIX)) {
    const status = key.slice(COLUMN_PREFIX.length);
    return isTaskStatus(status) ? status : null;
  }
  return TASK_STATUSES.find((status) => columns[status].some((task) => task.id === key)) ?? null;
}

interface DragState {
  columns: Columns;
  task: Task;
  from: TaskStatus;
  fromIndex: number;
}

/**
 * Kanban d'un projet. Glisser une carte (souris, tactile ou clavier : Espace, flèches, Espace)
 * change sa colonne et sa position tout de suite ; si le serveur refuse, la carte revient à sa place.
 */
export function TaskKanbanBoard({
  params,
  onOpenTask,
}: {
  params: KanbanParams;
  onOpenTask: (id: string) => void;
}) {
  const { t } = useTranslation();
  const kanban = useTaskKanban(params);
  const move = useMoveTask(params);
  const rights = useTaskRights(undefined);
  const [drag, setDrag] = useState<DragState | null>(null);
  const [createIn, setCreateIn] = useState<TaskStatus | null>(null);
  const sensors = useSensors(
    // Un petit déplacement est exigé : un simple clic ouvre la carte au lieu de la saisir.
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const data = kanban.data;
  const columns = drag?.columns ?? (data ? toColumns(data) : null);

  const titleOf = (id: UniqueIdentifier) =>
    columns
      ? (TASK_STATUSES.flatMap((status) => columns[status]).find((task) => task.id === id)?.title ??
        '')
      : '';
  const columnName = (id: UniqueIdentifier) => {
    const status = columns ? findColumn(columns, id) : null;
    return status ? t(`tasks.status.${status}` as const) : '';
  };

  const announcements: Announcements = {
    onDragStart: ({ active }) => t('tasks.kanban.picked', { title: titleOf(active.id) }),
    onDragOver: ({ active, over }) =>
      over
        ? t('tasks.kanban.over', { title: titleOf(active.id), column: columnName(over.id) })
        : t('tasks.kanban.outside', { title: titleOf(active.id) }),
    onDragEnd: ({ active, over }) =>
      over
        ? t('tasks.kanban.dropped', { title: titleOf(active.id), column: columnName(over.id) })
        : t('tasks.kanban.cancelled', { title: titleOf(active.id) }),
    onDragCancel: ({ active }) => t('tasks.kanban.cancelled', { title: titleOf(active.id) }),
  };

  const onDragStart = ({ active }: DragStartEvent) => {
    if (!data) return;
    const current = toColumns(data);
    const from = findColumn(current, active.id);
    if (!from) return;
    const fromIndex = current[from].findIndex((task) => task.id === active.id);
    const task = current[from][fromIndex];
    if (task) setDrag({ columns: current, task, from, fromIndex });
  };

  /** Passage d'une colonne à l'autre pendant le glisser : la carte y prend place visuellement. */
  const onDragOver = ({ active, over }: DragOverEvent) => {
    if (!over) return;
    setDrag((previous) => {
      if (!previous) return previous;
      const source = findColumn(previous.columns, active.id);
      const target = findColumn(previous.columns, over.id);
      if (!source || !target || source === target) return previous;
      const moving = previous.columns[source].find((task) => task.id === active.id);
      if (!moving) return previous;
      const targetTasks = previous.columns[target];
      const overIndex = targetTasks.findIndex((task) => task.id === over.id);
      const index = overIndex < 0 ? targetTasks.length : overIndex;
      return {
        ...previous,
        columns: {
          ...previous.columns,
          [source]: previous.columns[source].filter((task) => task.id !== active.id),
          [target]: [...targetTasks.slice(0, index), moving, ...targetTasks.slice(index)],
        },
      };
    });
  };

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    const current = drag;
    setDrag(null);
    if (!current || !over || !data) return;

    let next = current.columns;
    const column = findColumn(next, active.id);
    if (!column) return;
    // Réordonnancement dans la colonne d'arrivée.
    if (!String(over.id).startsWith(COLUMN_PREFIX) && over.id !== active.id) {
      const oldIndex = next[column].findIndex((task) => task.id === active.id);
      const newIndex = next[column].findIndex((task) => task.id === over.id);
      if (newIndex >= 0) next = { ...next, [column]: arrayMove(next[column], oldIndex, newIndex) };
    }
    const index = next[column].findIndex((task) => task.id === active.id);
    if (column === current.from && index === current.fromIndex) return;

    const afterTaskId = index > 0 ? (next[column][index - 1]?.id ?? null) : null;
    next = {
      ...next,
      [column]: next[column].map((task) =>
        task.id === current.task.id ? { ...task, status: column } : task,
      ),
    };
    move.mutate(
      { task: current.task, status: column, afterTaskId, board: toBoard(data, next) },
      {
        onError: (error) =>
          toast.error(
            isApiError(error) && error.is('VERSION_CONFLICT')
              ? t('tasks.kanban.conflict', { title: current.task.title })
              : t('tasks.kanban.moveFailed', {
                  title: current.task.title,
                  reason: errorMessage(error, t),
                }),
          ),
      },
    );
  };

  if (kanban.isPending) return <LoadingState rows={6} />;
  if (kanban.isError)
    return <ErrorState error={kanban.error} onRetry={() => void kanban.refetch()} />;
  if (!columns) return null;

  return (
    <>
      <DndContext
        sensors={sensors}
        collisionDetection={closestCorners}
        accessibility={{
          announcements,
          screenReaderInstructions: { draggable: t('tasks.kanban.instructions') },
        }}
        onDragStart={onDragStart}
        onDragOver={onDragOver}
        onDragEnd={onDragEnd}
        onDragCancel={() => setDrag(null)}
      >
        <div
          className="flex gap-3 overflow-x-auto pb-2"
          aria-busy={kanban.isFetching || move.isPending}
        >
          {TASK_STATUSES.map((status) => (
            <KanbanColumn
              key={status}
              status={status}
              tasks={columns[status]}
              onOpenTask={onOpenTask}
              onCreate={rights.privileged ? () => setCreateIn(status) : undefined}
            />
          ))}
        </div>
        <DragOverlay>
          {drag ? <KanbanCardView task={drag.task} className="rotate-1 shadow-lg" /> : null}
        </DragOverlay>
      </DndContext>
      <TaskFormDialog
        mode="create"
        projectId={params.project_id}
        defaultStatus={createIn ?? 'todo'}
        open={createIn !== null}
        onOpenChange={(open) => !open && setCreateIn(null)}
        onCreated={(task) => onOpenTask(task.id)}
      />
    </>
  );
}

function KanbanColumn({
  status,
  tasks,
  onOpenTask,
  onCreate,
}: {
  status: TaskStatus;
  tasks: Task[];
  onOpenTask: (id: string) => void;
  onCreate?: () => void;
}) {
  const { t } = useTranslation();
  const { setNodeRef, isOver } = useDroppable({ id: `${COLUMN_PREFIX}${status}` });
  const name = t(`tasks.status.${status}` as const);

  return (
    <section
      aria-label={t('tasks.kanban.column', { column: name, count: tasks.length })}
      className="flex w-72 shrink-0 flex-col rounded-lg bg-muted/60"
    >
      <header className="flex items-center gap-2 px-3 pt-3 pb-2">
        <StatusDot status={status} />
        <h3 className="text-sm font-semibold text-foreground">{name}</h3>
        <span className="text-xs text-muted-foreground tabular-nums">{tasks.length}</span>
        {onCreate ? (
          <Button
            variant="ghost"
            size="icon-xs"
            className="ml-auto"
            aria-label={t('tasks.kanban.createIn', { column: name })}
            onClick={onCreate}
          >
            <Plus />
          </Button>
        ) : null}
      </header>
      <SortableContext items={tasks.map((task) => task.id)} strategy={verticalListSortingStrategy}>
        <ul
          ref={setNodeRef}
          className={cn(
            'flex min-h-24 flex-1 flex-col gap-2 rounded-b-lg px-2 pb-3 transition-colors',
            isOver && 'bg-accent/60',
          )}
        >
          {tasks.map((task) => (
            <SortableCard key={task.id} task={task} onOpen={() => onOpenTask(task.id)} />
          ))}
          {tasks.length === 0 ? (
            <li className="rounded-md border border-dashed border-border px-3 py-6 text-center text-xs text-muted-foreground">
              {t('tasks.kanban.emptyColumn')}
            </li>
          ) : null}
        </ul>
      </SortableContext>
    </section>
  );
}

function SortableCard({ task, onOpen }: { task: Task; onOpen: () => void }) {
  const rights = useTaskRights(task);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({
    id: task.id,
    // Un collaborateur ne déplace que les tâches qui lui sont assignées (le serveur le vérifie aussi).
    disabled: !rights.canWork,
  });

  return (
    <li
      ref={setNodeRef}
      style={{ transform: CSS.Translate.toString(transform), transition }}
      className={cn(isDragging && 'opacity-40')}
    >
      <KanbanCardView
        task={task}
        onOpen={onOpen}
        drag={
          rights.canWork
            ? {
                // Souris et doigt : toute la carte se saisit, comme avant.
                pointer: { onPointerDown: listeners?.onPointerDown },
                // Clavier et lecteurs d'écran : la poignée (pas d'éléments interactifs imbriqués).
                handle: { ...attributes, ...listeners, ref: setActivatorNodeRef },
              }
            : undefined
        }
      />
    </li>
  );
}

function KanbanCardView({
  task,
  onOpen,
  drag,
  className,
}: {
  task: Task;
  onOpen?: () => void;
  drag?: {
    pointer: Record<string, unknown>;
    handle: Record<string, unknown> & { ref: (node: HTMLElement | null) => void };
  };
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <article
      {...drag?.pointer}
      aria-label={task.title}
      className={cn(
        'relative space-y-2 rounded-md border border-border bg-card p-3 text-left shadow-xs',
        drag && 'cursor-grab pr-8 active:cursor-grabbing',
        className,
      )}
    >
      {drag ? (
        <button
          type="button"
          {...drag.handle}
          aria-roledescription={t('tasks.kanban.card')}
          aria-label={t('tasks.kanban.move', { title: task.title })}
          className="absolute top-2 right-1.5 grid size-6 place-items-center rounded-sm text-muted-foreground outline-none hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
        >
          <GripVertical className="size-4" aria-hidden />
        </button>
      ) : null}
      {task.labels.length > 0 ? (
        <div className="flex flex-wrap gap-1">
          {task.labels.map((label) => (
            <LabelChip key={label.id} label={label} className="py-0" />
          ))}
        </div>
      ) : null}
      <button
        type="button"
        onClick={onOpen}
        className={cn(
          'block w-full rounded-sm text-left text-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
          task.status === 'done' ? 'text-muted-foreground line-through' : 'text-foreground',
        )}
      >
        {task.title}
      </button>
      <div className="flex items-end justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <TaskPriorityBadge priority={task.priority} quiet />
          <TaskMeta task={task} />
        </div>
        <AssigneeStack people={task.assignees} />
      </div>
    </article>
  );
}
