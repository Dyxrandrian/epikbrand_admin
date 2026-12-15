import { useMemo, useState } from 'react';
import type { RowSelectionState } from '@tanstack/react-table';
import { getRouteApi } from '@tanstack/react-router';
import { Copy, UserPlus, Users } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isRole, type Role } from '@/api/permissions';
import { ROLES } from '@/api/permissions.generated';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SegmentedFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import { selectedIds, selectionColumn, SelectionBar } from '@/components/data/selection';
import type { DataColumn } from '@/components/data/table-features';
import { EmptyState } from '@/components/states/empty-state';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { formatDate, formatRelative } from '@/lib/format';
import { Page } from '@/components/page';
import { UserFormDialog } from './user-form-dialog';
import { UserPreview } from './user-preview';
import { UserRowActions } from './user-row-actions';
import { UsersTabs } from './users-tabs';
import { UserStatusBadge } from './user-status-badge';
import { asDetail, listParams, useUsersList, type UserView } from './users-api';
import type { UsersSearch } from './users-search';

const route = getRouteApi('/app/users');

type StatusValue = 'all' | 'active' | 'inactive';

export function UsersPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const fullList = useCan('users.full_list');
  const canInvite = useCan('POST /auth/invitations');
  const [inviteOpen, setInviteOpen] = useState(false);
  const [selection, setSelection] = useState<RowSelectionState>({});
  const users = useUsersList(listParams(search));

  /** Tout changement de filtre ou de tri revient à la première page ; l'historique n'est pas encombré. */
  const setSearch = (patch: Partial<UsersSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });
  const openPreview = (id: string) =>
    void navigate({ search: (previous) => ({ ...previous, preview: id }) });
  const closePreview = () =>
    void navigate({ search: (previous) => ({ ...previous, preview: undefined }) });

  const filtersActive = Boolean(search.q || search.role || search.is_active !== undefined);
  const resetFilters = () => setSearch({ q: undefined, role: undefined, is_active: undefined });

  const columns = useMemo<DataColumn<UserView>[]>(() => {
    const list: DataColumn<UserView>[] = [
      selectionColumn<UserView>({
        selectPage: t('dataTable.selectPage'),
        selectRow: (user) => t('dataTable.selectRow', { name: user.name ?? '' }),
      }),
      {
        id: 'name',
        enableSorting: true,
        enableHiding: false,
        header: t('users.columns.name'),
        meta: { label: t('users.columns.name') },
        cell: ({ row }) => (
          <button
            type="button"
            onClick={() => row.original.id && openPreview(row.original.id)}
            className="rounded-sm text-left font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {row.original.name}
          </button>
        ),
      },
      {
        id: 'email',
        enableSorting: true,
        header: t('users.columns.email'),
        meta: { label: t('users.columns.email') },
        cell: ({ row }) => <span className="text-muted-foreground">{row.original.email}</span>,
      },
      {
        id: 'job_title',
        enableSorting: true,
        header: t('users.columns.jobTitle'),
        meta: { label: t('users.columns.jobTitle') },
        cell: ({ row }) => row.original.job_title,
      },
    ];
    if (!fullList) return list;
    // Colonnes de la fiche complète : absentes de l'annuaire d'un collaborateur (R18).
    return [
      ...list,
      {
        id: 'role',
        header: t('users.columns.role'),
        meta: { label: t('users.columns.role') },
        cell: ({ row }) => {
          const role = asDetail(row.original)?.role;
          return isRole(role) ? (
            <Badge variant="outline">{t(`roles.${role}` as const)}</Badge>
          ) : null;
        },
      },
      {
        id: 'status',
        header: t('users.columns.status'),
        meta: { label: t('users.columns.status') },
        cell: ({ row }) => {
          const detail = asDetail(row.original);
          return detail?.is_active === undefined ? null : (
            <UserStatusBadge active={detail.is_active} verified={detail.is_verified} />
          );
        },
      },
      {
        id: 'last_login_at',
        header: t('users.columns.lastLogin'),
        meta: { label: t('users.columns.lastLogin'), className: 'whitespace-nowrap' },
        cell: ({ row }) => {
          const detail = asDetail(row.original);
          if (!detail) return null;
          return detail.last_login_at ? formatRelative(detail.last_login_at) : t('users.never');
        },
      },
      {
        id: 'created_at',
        enableSorting: true,
        header: t('users.columns.createdAt'),
        meta: { label: t('users.columns.createdAt'), className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => {
          const createdAt = asDetail(row.original)?.created_at;
          return createdAt ? formatDate(createdAt) : null;
        },
      },
      {
        id: 'actions',
        enableHiding: false,
        header: () => <span className="sr-only">{t('users.actions')}</span>,
        meta: { className: 'w-12 text-right' },
        cell: ({ row }) => {
          const detail = asDetail(row.original);
          return detail ? <UserRowActions user={detail} /> : null;
        },
      },
    ];
    // openPreview ne dépend que de navigate, stable pour la page.
    // oxlint-disable-next-line react-hooks/exhaustive-deps
  }, [t, fullList]);

  const roleOptions: FilterOption<Role>[] = ROLES.map((role) => ({
    value: role,
    label: t(`roles.${role}` as const),
  }));
  const statusOptions: FilterOption<StatusValue>[] = [
    { value: 'all', label: t('users.status.all') },
    { value: 'active', label: t('users.status.active') },
    { value: 'inactive', label: t('users.status.inactive') },
  ];
  const status: StatusValue =
    search.is_active === undefined ? 'all' : search.is_active ? 'active' : 'inactive';

  const copyEmails = async () => {
    const ids = new Set(selectedIds(selection));
    const emails = (users.data?.items ?? []).flatMap((user) =>
      user.id && ids.has(user.id) && user.email ? [user.email] : [],
    );
    try {
      await navigator.clipboard.writeText(emails.join(', '));
      toast.success(t('users.emailsCopied', { count: emails.length }));
    } catch {
      toast.error(t('users.copyFailed'));
    }
  };

  return (
    <Page
      title={t('users.title')}
      description={fullList ? t('users.description') : t('users.directoryDescription')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <UsersTabs />
          {canInvite ? (
            <Button onClick={() => setInviteOpen(true)}>
              <UserPlus />
              {t('users.invite')}
            </Button>
          ) : null}
        </div>
      }
    >
      <SelectionBar selection={selection} onClear={() => setSelection({})}>
        <Button variant="outline" size="sm" onClick={() => void copyEmails()}>
          <Copy />
          {t('users.copyEmails')}
        </Button>
      </SelectionBar>

      <DataTable
        tableId="users"
        columns={columns}
        data={users.data?.items}
        getRowId={(user) => user.id ?? ''}
        meta={users.data?.meta}
        status={users.status}
        error={users.error}
        onRetry={() => void users.refetch()}
        isFetching={users.isFetching && users.isPlaceholderData}
        sort={search.sort}
        onSortChange={(sort) => setSearch({ sort })}
        onPageChange={(page) => setSearch({ page }, true)}
        onPerPageChange={(per_page) => setSearch({ per_page })}
        rowSelection={selection}
        onRowSelectionChange={setSelection}
        toolbar={
          <>
            <SearchFilter
              value={search.q}
              onChange={(q) => setSearch({ q })}
              placeholder={t('users.searchPlaceholder')}
            />
            {fullList ? (
              <>
                <SelectFilter
                  label={t('users.columns.role')}
                  value={search.role}
                  options={roleOptions}
                  onChange={(role) => setSearch({ role })}
                />
                <SegmentedFilter
                  label={t('users.status.label')}
                  value={status}
                  options={statusOptions}
                  onChange={(next) =>
                    setSearch({ is_active: next === 'all' ? undefined : next === 'active' })
                  }
                />
              </>
            ) : null}
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={Users}
            title={filtersActive ? t('users.emptyFiltered') : t('users.empty')}
            description={filtersActive ? t('users.emptyFilteredHint') : undefined}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : canInvite ? (
                <Button size="sm" onClick={() => setInviteOpen(true)}>
                  <UserPlus />
                  {t('users.invite')}
                </Button>
              ) : undefined
            }
          />
        }
      />

      <UserPreview userId={search.preview} onClose={closePreview} />
      <UserFormDialog mode="invite" open={inviteOpen} onOpenChange={setInviteOpen} />
    </Page>
  );
}
