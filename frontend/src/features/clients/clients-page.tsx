import { useMemo, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Plus, UserSquare2 } from 'lucide-react';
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
import { EmptyState } from '@/components/states/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { formatDate } from '@/lib/format';
import { ClientActions } from './client-actions';
import { ClientFormDialog } from './client-form-dialog';
import { listParams, useClientsList, type Client } from './clients-api';
import type { ClientsSearch } from './clients-search';

const route = getRouteApi('/app/clients');

/** Filtre booléen de l'API présenté en choix explicites ; « Tous » retire le filtre. */
type Presence = 'with' | 'without';
const toPresence = (value: boolean | undefined): Presence | undefined =>
  value === undefined ? undefined : value ? 'with' : 'without';
const fromPresence = (value: Presence | undefined): boolean | undefined =>
  value === undefined ? undefined : value === 'with';

export function ClientsPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const privileged = useCan('clients.archived');
  const canCreate = useCan('POST /clients');
  const [createOpen, setCreateOpen] = useState(false);
  const clients = useClientsList(listParams(search));

  const setSearch = (patch: Partial<ClientsSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const filtersActive = Boolean(
    search.q ||
    search.archived ||
    search.has_projects !== undefined ||
    search.has_unpaid_invoices !== undefined,
  );
  const resetFilters = () =>
    setSearch({
      q: undefined,
      archived: undefined,
      has_projects: undefined,
      has_unpaid_invoices: undefined,
    });

  const columns = useMemo<DataColumn<Client>[]>(
    () => [
      {
        id: 'company_name',
        enableSorting: true,
        enableHiding: false,
        header: t('clients.fields.companyName'),
        meta: { label: t('clients.fields.companyName') },
        cell: ({ row }) => (
          <span className="flex items-center gap-2">
            <Link
              to="/clients/$clientId"
              params={{ clientId: row.original.id ?? '' }}
              className="rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.company_name}
            </Link>
            {row.original.archived_at ? (
              <Badge variant="outline" className="text-muted-foreground">
                {t('clients.archivedBadge')}
              </Badge>
            ) : null}
          </span>
        ),
      },
      {
        id: 'contact_name',
        header: t('clients.fields.contactName'),
        meta: { label: t('clients.fields.contactName') },
        cell: ({ row }) => row.original.contact_name,
      },
      {
        id: 'email',
        header: t('clients.fields.email'),
        meta: { label: t('clients.fields.email') },
        cell: ({ row }) =>
          row.original.email ? (
            <a
              href={`mailto:${row.original.email}`}
              className="text-muted-foreground hover:underline"
            >
              {row.original.email}
            </a>
          ) : null,
      },
      {
        id: 'phone',
        header: t('clients.fields.phone'),
        meta: { label: t('clients.fields.phone'), className: 'whitespace-nowrap' },
        cell: ({ row }) => row.original.phone,
      },
      {
        id: 'created_at',
        enableSorting: true,
        header: t('clients.fields.createdAt'),
        meta: { label: t('clients.fields.createdAt'), className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => (row.original.created_at ? formatDate(row.original.created_at) : null),
      },
      {
        id: 'updated_at',
        enableSorting: true,
        header: t('clients.fields.updatedAt'),
        meta: { label: t('clients.fields.updatedAt'), className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => (row.original.updated_at ? formatDate(row.original.updated_at) : null),
      },
      {
        id: 'actions',
        enableHiding: false,
        header: () => <span className="sr-only">{t('clients.actions')}</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => <ClientActions client={row.original} />,
      },
    ],
    [t],
  );

  const projectOptions: FilterOption<Presence>[] = [
    { value: 'with', label: t('clients.filters.withProjects') },
    { value: 'without', label: t('clients.filters.withoutProjects') },
  ];
  const unpaidOptions: FilterOption<Presence>[] = [
    { value: 'with', label: t('clients.filters.withUnpaid') },
    { value: 'without', label: t('clients.filters.withoutUnpaid') },
  ];

  return (
    <Page
      title={t('clients.title')}
      description={t('clients.description')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu resource="clients" filters={listParams(search)} filtered={filtersActive} />
          <SavedViewsMenu
            resource="clients"
            search={search}
            onApply={(next, { replace }) =>
              void navigate({ search: next as typeof search, replace })
            }
          />
          {canCreate ? (
            <Button onClick={() => setCreateOpen(true)}>
              <Plus />
              {t('clients.create')}
            </Button>
          ) : null}
        </div>
      }
    >
      <DataTable
        tableId="clients"
        columns={columns}
        data={clients.data?.items}
        getRowId={(client) => client.id ?? ''}
        meta={clients.data?.meta}
        status={clients.status}
        error={clients.error}
        onRetry={() => void clients.refetch()}
        isFetching={clients.isFetching && clients.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('clients.searchPlaceholder')}
            />
            <SelectFilter
              label={t('clients.filters.projects')}
              value={toPresence(search.has_projects)}
              options={projectOptions}
              onChange={(value) => setSearch({ has_projects: fromPresence(value) })}
            />
            {privileged ? (
              <>
                <SelectFilter
                  label={t('clients.filters.invoices')}
                  value={toPresence(search.has_unpaid_invoices)}
                  options={unpaidOptions}
                  onChange={(value) => setSearch({ has_unpaid_invoices: fromPresence(value) })}
                />
                <ArchivedFilter
                  value={search.archived}
                  onChange={(archived) => setSearch({ archived })}
                />
              </>
            ) : null}
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={UserSquare2}
            title={filtersActive ? t('clients.emptyFiltered') : t('clients.empty')}
            description={filtersActive ? t('clients.emptyFilteredHint') : t('clients.emptyHint')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : canCreate ? (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus />
                  {t('clients.create')}
                </Button>
              ) : undefined
            }
          />
        }
      />

      <ClientFormDialog mode="create" open={createOpen} onOpenChange={setCreateOpen} />
    </Page>
  );
}
