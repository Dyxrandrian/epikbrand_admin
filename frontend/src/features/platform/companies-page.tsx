import { useState } from 'react';
import { getRouteApi } from '@tanstack/react-router';
import { Building2, Activity, Plus } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { env } from '@/config/env';
import { formatBytes, formatDate, formatNumber, formatRelative } from '@/lib/format';
import { initials } from '@/lib/initials';
import { CompanySheet } from './company-sheet';
import { CreateCompanyDialog } from './create-company-dialog';
import { companyHost, useCompanies, type PlatformCompany } from './platform-api';
import type { CompaniesSearch } from './platform-search';

const route = getRouteApi('/app/platform/companies');

/**
 * Console du super-administrateur Tupleo : toutes les entreprises de la plateforme, leur
 * premier administrateur, leur activité. Aucune donnée métier n'y est lisible.
 */
export function CompaniesPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const [createOpen, setCreateOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const list = useCompanies({
    page: search.page,
    per_page: search.per_page,
    q: search.q,
    sort: search.sort,
    status: search.status,
  });
  const selected = list.data?.items.find((company) => company.id === selectedId) ?? null;
  const counts = list.data?.meta.counts;

  const setSearch = (patch: Partial<CompaniesSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });
  const filtersActive = Boolean(search.q || search.status);
  const reset = () => setSearch({ q: undefined, status: undefined });

  const columns: DataColumn<PlatformCompany>[] = [
    {
      id: 'name',
      enableSorting: true,
      header: t('platform.fields.company'),
      meta: { label: t('platform.fields.company') },
      cell: ({ row }) => (
        <button
          type="button"
          onClick={() => setSelectedId(row.original.id)}
          className="flex items-center gap-3 text-left outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          <span
            aria-hidden
            className="flex size-8 shrink-0 items-center justify-center rounded-md bg-muted text-xs font-semibold"
          >
            {initials(row.original.name)}
          </span>
          <span className="min-w-0">
            <span className="block truncate font-medium hover:underline">{row.original.name}</span>
            <span className="block truncate font-mono text-xs text-muted-foreground">
              {companyHost(row.original.slug)}
            </span>
          </span>
        </button>
      ),
    },
    {
      id: 'status',
      header: t('platform.fields.status'),
      meta: { label: t('platform.fields.status') },
      cell: ({ row }) =>
        row.original.status === 'suspended' ? (
          <StatusBadge tone="danger">{t('platform.status.suspended')}</StatusBadge>
        ) : (
          <StatusBadge tone="success">{t('platform.status.active')}</StatusBadge>
        ),
    },
    {
      id: 'owner',
      header: t('platform.fields.owner'),
      meta: { label: t('platform.fields.owner') },
      cell: ({ row }) =>
        row.original.owner ? (
          <span className="flex min-w-0 flex-col">
            <span className="truncate">{row.original.owner.name}</span>
            <span className="truncate text-xs text-muted-foreground">
              {row.original.owner.invitation_pending
                ? t('platform.invitationPending')
                : row.original.owner.email}
            </span>
          </span>
        ) : (
          '—'
        ),
    },
    {
      id: 'members',
      header: t('platform.fields.members'),
      meta: { label: t('platform.fields.members'), className: 'tabular-nums whitespace-nowrap' },
      cell: ({ row }) =>
        t('platform.members', {
          active: formatNumber(row.original.users_active),
          total: formatNumber(row.original.users_total),
        }),
    },
    {
      id: 'storage',
      header: t('platform.fields.storage'),
      meta: { label: t('platform.fields.storage'), className: 'tabular-nums whitespace-nowrap' },
      cell: ({ row }) => formatBytes(row.original.storage_used_bytes),
    },
    {
      id: 'last_activity',
      header: t('platform.fields.lastActivity'),
      meta: {
        label: t('platform.fields.lastActivity'),
        className: 'whitespace-nowrap text-muted-foreground',
      },
      cell: ({ row }) =>
        row.original.last_activity_at
          ? formatRelative(row.original.last_activity_at)
          : t('platform.never'),
    },
    {
      id: 'created_at',
      enableSorting: true,
      header: t('platform.fields.createdAt'),
      meta: {
        label: t('platform.fields.createdAt'),
        className: 'whitespace-nowrap text-muted-foreground',
      },
      cell: ({ row }) => formatDate(row.original.created_at),
    },
  ];

  const statusOptions: FilterOption<'active' | 'suspended'>[] = [
    {
      value: 'active',
      label: counts
        ? `${t('platform.status.active')} · ${formatNumber(counts.active)}`
        : t('platform.status.active'),
    },
    {
      value: 'suspended',
      label: counts
        ? `${t('platform.status.suspended')} · ${formatNumber(counts.suspended)}`
        : t('platform.status.suspended'),
    },
  ];

  return (
    <Page
      title={t('platform.title')}
      description={t('platform.description')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          {env.statusAdminUrl ? (
            <Button asChild variant="outline">
              <a href={env.statusAdminUrl} target="_blank" rel="noopener noreferrer">
                <Activity aria-hidden />
                {t('status.manage')}
              </a>
            </Button>
          ) : null}
          <Button onClick={() => setCreateOpen(true)}>
            <Plus aria-hidden />
            {t('platform.create')}
          </Button>
        </div>
      }
    >
      <DataTable
        tableId="platform-companies"
        columns={columns}
        data={list.data?.items}
        getRowId={(company) => company.id}
        meta={list.data?.meta}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        isFetching={list.isFetching && list.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('platform.searchPlaceholder')}
            />
            <SelectFilter
              label={t('platform.fields.status')}
              value={search.status}
              options={statusOptions}
              onChange={(status) => setSearch({ status })}
            />
            <ResetFilters active={filtersActive} onReset={reset} />
          </>
        }
        empty={
          <EmptyState
            icon={Building2}
            title={filtersActive ? t('platform.emptyFiltered') : t('platform.empty')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={reset}>
                  {t('filters.reset')}
                </Button>
              ) : (
                <Button size="sm" onClick={() => setCreateOpen(true)}>
                  <Plus aria-hidden />
                  {t('platform.create')}
                </Button>
              )
            }
          />
        }
      />

      <CreateCompanyDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(company) => {
          setSearch({ q: undefined, status: undefined, sort: undefined });
          setSelectedId(company.id);
        }}
      />
      <CompanySheet company={selected} onOpenChange={(open) => !open && setSelectedId(null)} />
    </Page>
  );
}
