import { useMemo, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FolderKanban, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import {
  ArchivedFilter,
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { Page } from '@/components/page';
import { ExportMenu } from '@/features/imports';
import { SavedViewsMenu } from '@/features/shortcuts';
import { ClientPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { formatDate, formatMoney } from '@/lib/format';
import { ProgressMeter } from './progress-meter';
import { ProjectActions } from './project-actions';
import { ProjectFormDialog } from './project-form-dialog';
import { ProjectStatusBadge } from './project-status';
import {
  clientName,
  DEADLINE_FILTERS,
  listParams,
  PROJECT_STATUSES,
  useProjectsList,
  type DeadlineFilter,
  type Project,
  type ProjectStatus,
} from './projects-api';
import type { ProjectsSearch } from './projects-search';

const route = getRouteApi('/app/projects');

export function ProjectsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  // Admin et manager voient tous les projets, le budget et les archivés (ProjectService.list).
  const privileged = useCan('projects.all');
  const canCreate = useCan('POST /projects');
  const [createOpen, setCreateOpen] = useState(false);
  const projects = useProjectsList(listParams(search));

  const setSearch = (patch: Partial<ProjectsSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const filtersActive = Boolean(
    search.q || search.archived || search.status || search.client_id || search.deadline,
  );
  const resetFilters = () =>
    setSearch({
      q: undefined,
      archived: undefined,
      status: undefined,
      client_id: undefined,
      deadline: undefined,
    });

  const columns = useMemo<DataColumn<Project>[]>(() => {
    const list: DataColumn<Project>[] = [
      {
        id: 'title',
        enableSorting: true,
        enableHiding: false,
        header: t('projects.fields.title'),
        meta: { label: t('projects.fields.title') },
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <Link
              to="/projects/$projectId"
              params={{ projectId: row.original.id ?? '' }}
              className="rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.title}
            </Link>
            {row.original.archived_at ? (
              <Badge variant="outline" className="text-muted-foreground">
                {t('projects.archivedBadge')}
              </Badge>
            ) : null}
          </span>
        ),
      },
      {
        id: 'client',
        header: t('projects.fields.client'),
        meta: { label: t('projects.fields.client') },
        cell: ({ row }) =>
          row.original.client_id && clientName(row.original) ? (
            <Link
              to="/clients/$clientId"
              params={{ clientId: row.original.client_id }}
              className="text-muted-foreground hover:underline"
            >
              {clientName(row.original)}
            </Link>
          ) : null,
      },
      {
        id: 'status',
        enableSorting: true,
        header: t('projects.fields.status'),
        meta: { label: t('projects.fields.status') },
        cell: ({ row }) => <ProjectStatusBadge status={row.original.status} />,
      },
      {
        id: 'progress',
        header: t('projects.fields.progress'),
        meta: { label: t('projects.fields.progress'), className: 'w-40' },
        cell: ({ row }) => (
          <ProgressMeter value={row.original.progress} label={row.original.title ?? ''} />
        ),
      },
      {
        id: 'deadline',
        enableSorting: true,
        header: t('projects.fields.deadline'),
        meta: { label: t('projects.fields.deadline'), className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) =>
          row.original.deadline ? (
            <span className={row.original.is_overdue ? 'font-medium text-destructive' : undefined}>
              {formatDate(row.original.deadline)}
              {row.original.is_overdue ? (
                <span className="sr-only"> {t('projects.overdue')}</span>
              ) : null}
            </span>
          ) : null,
      },
    ];
    if (privileged) {
      list.push({
        id: 'budget_ht',
        enableSorting: true,
        header: t('projects.fields.budget'),
        meta: { label: t('projects.fields.budget'), className: 'text-right tabular-nums' },
        cell: ({ row }) =>
          row.original.budget_ht === null || row.original.budget_ht === undefined
            ? null
            : formatMoney(row.original.budget_ht),
      });
    }
    list.push({
      id: 'actions',
      enableHiding: false,
      header: () => <span className="sr-only">{t('projects.actions')}</span>,
      meta: { className: 'w-12 text-right' },
      cell: ({ row }) => <ProjectActions project={row.original} />,
    });
    return list;
  }, [t, privileged]);

  const statusOptions: FilterOption<ProjectStatus>[] = PROJECT_STATUSES.map((status) => ({
    value: status,
    label: t(`projects.status.${status}` as const),
  }));
  const deadlineOptions: FilterOption<DeadlineFilter>[] = DEADLINE_FILTERS.map((value) => ({
    value,
    label: t(`projects.deadlineFilter.${value}` as const),
  }));

  return (
    <Page
      title={t('projects.title')}
      description={privileged ? t('projects.description') : t('projects.descriptionMine')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu resource="projects" filters={listParams(search)} filtered={filtersActive} />
          <SavedViewsMenu
            resource="projects"
            search={search}
            onApply={(next, { replace }) =>
              void navigate({ search: next as typeof search, replace })
            }
          />
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus />
              {t('projects.create')}
            </Button>
          ) : null}
        </div>
      }
    >
      <DataTable
        tableId="projects"
        columns={columns}
        data={projects.data?.items}
        getRowId={(project) => project.id ?? ''}
        meta={projects.data?.meta}
        status={projects.status}
        error={projects.error}
        onRetry={() => void projects.refetch()}
        isFetching={projects.isFetching && projects.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('projects.searchPlaceholder')}
            />
            <SelectFilter
              label={t('projects.fields.status')}
              value={search.status}
              options={statusOptions}
              onChange={(status) => setSearch({ status })}
            />
            <SelectFilter
              label={t('projects.fields.deadline')}
              value={search.deadline}
              options={deadlineOptions}
              onChange={(deadline) => setSearch({ deadline })}
            />
            <ClientPicker
              value={search.client_id ?? null}
              onChange={(client_id) => setSearch({ client_id: client_id ?? undefined })}
              placeholder={t('projects.allClients')}
              clearable
              className="w-56"
            />
            {privileged ? (
              <ArchivedFilter
                value={search.archived}
                onChange={(archived) => setSearch({ archived })}
              />
            ) : null}
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={FolderKanban}
            title={filtersActive ? t('projects.emptyFiltered') : t('projects.empty')}
            description={
              filtersActive
                ? t('projects.emptyFilteredHint')
                : privileged
                  ? t('projects.emptyHint')
                  : t('projects.emptyMineHint')
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : canCreate ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus />
                  {t('projects.create')}
                </Button>
              ) : undefined
            }
          />
        }
      />

      <ProjectFormDialog mode="create" open={createOpen} onOpenChange={setCreateOpen} />
    </Page>
  );
}
