import { LoadingState } from '@/components/states/loading-state';
import { lazy, Suspense, useCallback, useState, type ReactNode } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import {
  CalendarDays,
  CheckCircle2,
  Columns3,
  FolderKanban,
  List,
  Plus,
  type LucideIcon,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  ArchivedFilter,
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import { Page } from '@/components/page';
import { ExportMenu } from '@/features/imports';
import { SavedViewsMenu } from '@/features/shortcuts';
import { ProjectPicker, UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { TaskDetailSheet } from './task-detail-sheet';
import { TaskFormDialog } from './task-form-dialog';
import { TaskKanbanBoard } from './task-kanban';
import { TaskListView } from './task-list';
import { MyTasksView } from './task-mine';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  useLabels,
  type TaskPriority,
  type TaskStatus,
} from './tasks-api';
import { TASK_VIEWS, type TaskView, type TasksSearch } from './tasks-search';

/* Le calendrier (FullCalendar) n'est chargé qu'à l'ouverture de la vue Calendrier (R35). */
const TaskCalendarView = lazy(() =>
  import('./task-calendar').then((m) => ({ default: m.TaskCalendarView })),
);

const route = getRouteApi('/app/tasks');

const VIEW_ICONS: Record<TaskView, LucideIcon> = {
  mine: CheckCircle2,
  list: List,
  kanban: Columns3,
  calendar: CalendarDays,
};

const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

export function TasksPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const privileged = useCan('tasks.manage');
  const canCreate = useCan('POST /tasks');
  const labels = useLabels();
  const [createOpen, setCreateOpen] = useState(false);
  const view: TaskView = search.view ?? 'mine';

  const setSearch = useCallback(
    (patch: Partial<TasksSearch>, keepPage = false) =>
      void navigate({
        search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
        replace: true,
      }),
    [navigate],
  );
  const openTask = useCallback((id: string) => setSearch({ task: id }, true), [setSearch]);

  const statusOptions: FilterOption<TaskStatus>[] = TASK_STATUSES.map((status) => ({
    value: status,
    label: t(`tasks.status.${status}` as const),
  }));
  const priorityOptions: FilterOption<TaskPriority>[] = TASK_PRIORITIES.map((priority) => ({
    value: priority,
    label: t(`tasks.priority.${priority}` as const),
  }));
  const labelOptions: FilterOption<string>[] = (labels.data ?? []).flatMap((label) =>
    label.id ? [{ value: label.id, label: label.name ?? '' }] : [],
  );

  const projectFilter = (
    <ProjectPicker
      value={search.project_id ?? null}
      onChange={(id) => setSearch({ project_id: id ?? undefined })}
      placeholder={t('tasks.filters.allProjects')}
      className="w-56"
    />
  );
  const assigneeFilter = (
    <UserPicker
      value={search.assignee_id ?? null}
      onChange={(id) => setSearch({ assignee_id: id ?? undefined })}
      placeholder={t('tasks.filters.allAssignees')}
      className="w-52"
    />
  );
  const priorityFilter = (
    <SelectFilter
      label={t('tasks.fields.priority')}
      value={search.priority}
      options={priorityOptions}
      onChange={(priority) => setSearch({ priority })}
    />
  );
  const labelFilter =
    labelOptions.length > 0 ? (
      <SelectFilter
        label={t('tasks.fields.labels')}
        value={search.label_id}
        options={labelOptions}
        onChange={(label_id) => setSearch({ label_id })}
      />
    ) : null;

  const listQuery = {
    page: search.page,
    per_page: search.per_page,
    q: search.q,
    sort: search.sort,
    archived: search.archived,
    project_id: search.project_id,
    status: search.status,
    priority: search.priority,
    assignee_id: search.assignee_id,
    label_id: search.label_id,
    overdue: search.overdue,
  };
  const listFiltersActive = Boolean(
    search.q ||
    search.project_id ||
    search.status ||
    search.priority ||
    search.assignee_id ||
    search.label_id ||
    search.overdue !== undefined ||
    search.archived,
  );
  const resetFilters = () =>
    setSearch({
      q: undefined,
      project_id: undefined,
      status: undefined,
      priority: undefined,
      assignee_id: undefined,
      label_id: undefined,
      overdue: undefined,
      archived: undefined,
    });

  return (
    <Page
      title={t('tasks.title')}
      description={privileged ? t('tasks.description') : t('tasks.descriptionMine')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu resource="tasks" filters={listQuery} filtered={listFiltersActive} />
          <SavedViewsMenu
            resource="tasks"
            search={search}
            onApply={(next, { replace }) =>
              void navigate({ search: next as typeof search, replace })
            }
          />
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus />
              {t('tasks.create')}
            </Button>
          ) : null}
        </div>
      }
    >
      <nav
        aria-label={t('tasks.views.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {TASK_VIEWS.map((item) => {
          const Icon = VIEW_ICONS[item];
          return (
            <Link
              key={item}
              from="/tasks"
              to="/tasks"
              search={(previous) => ({
                ...previous,
                view: item === 'mine' ? undefined : item,
                page: undefined,
              })}
              replace
              aria-current={item === view ? 'page' : undefined}
              className={TAB_CLASS}
            >
              <Icon className="size-4" aria-hidden />
              {t(`tasks.views.${item}` as const)}
            </Link>
          );
        })}
      </nav>

      {view === 'mine' ? (
        <MyTasksView
          includeDone={search.done === true}
          onIncludeDoneChange={(done) => setSearch({ done: done || undefined })}
          onOpenTask={openTask}
        />
      ) : null}

      {view === 'list' ? (
        <TaskListView
          params={listQuery}
          sort={search.sort}
          filtersActive={listFiltersActive}
          onSortChange={(sort) => setSearch({ sort })}
          onPageChange={(page) => setSearch({ page }, true)}
          onPerPageChange={(per_page) => setSearch({ per_page })}
          onResetFilters={resetFilters}
          onOpenTask={openTask}
          toolbar={
            <>
              <SearchFilter
                value={search.q}
                onChange={(q) => setSearch({ q })}
                placeholder={t('tasks.searchPlaceholder')}
              />
              {projectFilter}
              <SelectFilter
                label={t('tasks.fields.status')}
                value={search.status}
                options={statusOptions}
                onChange={(status) => setSearch({ status })}
              />
              {priorityFilter}
              {assigneeFilter}
              {labelFilter}
              <SelectFilter
                label={t('tasks.filters.deadline')}
                value={search.overdue === true ? 'overdue' : undefined}
                options={[{ value: 'overdue', label: t('tasks.overdue') }]}
                onChange={(value) => setSearch({ overdue: value ? true : undefined })}
              />
              {privileged ? (
                <ArchivedFilter
                  value={search.archived}
                  onChange={(archived) => setSearch({ archived })}
                />
              ) : null}
              <ResetFilters active={listFiltersActive} onReset={resetFilters} />
            </>
          }
        />
      ) : null}

      {view === 'kanban' ? (
        <>
          <FilterRow>
            {projectFilter}
            {assigneeFilter}
            {labelFilter}
            {priorityFilter}
          </FilterRow>
          {search.project_id ? (
            <TaskKanbanBoard
              params={{
                project_id: search.project_id,
                assignee_id: search.assignee_id,
                label_id: search.label_id,
                priority: search.priority,
              }}
              onOpenTask={openTask}
            />
          ) : (
            <EmptyState
              icon={FolderKanban}
              title={t('tasks.kanban.pickProject')}
              description={t('tasks.kanban.pickProjectHint')}
            />
          )}
        </>
      ) : null}

      {view === 'calendar' ? (
        <>
          <FilterRow>
            {projectFilter}
            {assigneeFilter}
          </FilterRow>
          <Suspense fallback={<LoadingState rows={6} />}>
            <TaskCalendarView
              filters={{ project_id: search.project_id, assignee_id: search.assignee_id }}
              onOpenTask={openTask}
            />
          </Suspense>
        </>
      ) : null}

      <TaskDetailSheet
        taskId={search.task ?? null}
        onOpenChange={(open) => !open && setSearch({ task: undefined }, true)}
        onOpenTask={openTask}
      />
      <TaskFormDialog
        mode="create"
        // Depuis le Kanban, la tâche va dans le projet affiché ; ailleurs, le projet est choisi.
        projectId={view === 'kanban' ? search.project_id : undefined}
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(task) => openTask(task.id)}
      />
    </Page>
  );
}

function FilterRow({ children }: { children: ReactNode }) {
  return <div className="flex flex-wrap items-center gap-2">{children}</div>;
}
