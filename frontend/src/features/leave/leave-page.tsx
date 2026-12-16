import { useMemo, useState } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { CalendarDays, Check, Plus, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { DataTable } from '@/components/data/data-table';
import { ResetFilters, SelectFilter, type FilterOption } from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { DateField } from '@/components/forms/date-field';
import { Page } from '@/components/page';
import { UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { useAuthStore, useCan } from '@/features/auth';
import { formatDateTime } from '@/lib/format';
import {
  availableRequestActions,
  REQUEST_STATUSES,
  useDecideLeaveRequest,
  useLeaveRequests,
  useLeaveTypes,
  type LeaveRequest,
  type RequestStatus,
} from './leave-api';
import { LeaveBalancesView } from './leave-balances';
import { LeaveCalendarView } from './leave-calendar';
import { LeaveRequestDialog } from './leave-request-dialog';
import { LEAVE_TABS, PRIVILEGED_LEAVE_TABS, type LeaveSearch, type LeaveTab } from './leave-search';
import {
  DecisionDialog,
  formatDays,
  LeavePeriod,
  PersonCell,
  RequestStatusBadge,
  TAB_CLASS,
} from './request-ui';

const route = getRouteApi('/app/leave');

/** Congés : mes demandes, file d'approbation, toutes les demandes, calendrier, soldes. */
export function LeavePage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const privileged = useCan('POST /leave-requests/{id}/approve');
  const canRequest = useCan('POST /leave-requests');
  const [creating, setCreating] = useState(false);

  const tabs = LEAVE_TABS.filter((tab) => privileged || !PRIVILEGED_LEAVE_TABS.includes(tab));
  const fallback: LeaveTab = privileged ? 'approvals' : 'mine';
  const tab: LeaveTab = search.tab && tabs.includes(search.tab) ? search.tab : fallback;

  const setSearch = (patch: Partial<LeaveSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  return (
    <Page
      title={t('leave.title')}
      description={privileged ? t('leave.description') : t('leave.descriptionMine')}
      actions={
        canRequest ? (
          <Button onClick={() => setCreating(true)}>
            <Plus />
            {t('leave.create')}
          </Button>
        ) : null
      }
    >
      <nav
        aria-label={t('leave.tabs.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {tabs.map((item) => (
          <Link
            key={item}
            from="/leave"
            to="/leave"
            search={{ tab: item === fallback ? undefined : item }}
            replace
            aria-current={item === tab ? 'page' : undefined}
            className={TAB_CLASS}
          >
            {t(`leave.tabs.${item}` as const)}
          </Link>
        ))}
      </nav>

      {tab === 'calendar' ? (
        <LeaveCalendarView
          view={search.view ?? 'month'}
          date={search.date}
          onChange={(patch) => setSearch(patch)}
        />
      ) : tab === 'balances' ? (
        <LeaveBalancesView
          year={search.year}
          userId={privileged ? search.user_id : undefined}
          onChange={(patch) => setSearch(patch)}
        />
      ) : (
        <LeaveRequestsTable tab={tab} search={search} setSearch={setSearch} />
      )}

      <LeaveRequestDialog open={creating} onOpenChange={setCreating} />
    </Page>
  );
}

function LeaveRequestsTable({
  tab,
  search,
  setSearch,
}: {
  tab: Exclude<LeaveTab, 'calendar' | 'balances'>;
  search: LeaveSearch;
  setSearch: (patch: Partial<LeaveSearch>, keepPage?: boolean) => void;
}) {
  const { t } = useTranslation();
  const meId = useAuthStore((state) => state.profile?.id);
  const privileged = useCan('POST /leave-requests/{id}/approve');
  const types = useLeaveTypes();
  const [deciding, setDeciding] = useState<{
    request: LeaveRequest;
    action: 'approve' | 'reject';
  } | null>(null);
  const decide = useDecideLeaveRequest();

  const list = useLeaveRequests({
    page: search.page,
    per_page: search.per_page,
    // La file d'approbation se lit du plus ancien au plus récent : premier arrivé, premier servi.
    sort: search.sort ?? (tab === 'approvals' ? 'created_at' : '-start_date'),
    status: tab === 'approvals' ? 'pending' : search.status,
    // Un collaborateur ne voit que ses demandes : le serveur filtre, `user_id` lui est refusé.
    user_id: tab === 'mine' ? (privileged ? meId : undefined) : search.user_id,
    leave_type_id: search.leave_type_id,
    from: search.from,
    to: search.to,
  });

  const showPerson = tab !== 'mine';
  const columns = useMemo<DataColumn<LeaveRequest>[]>(
    () => [
      ...(showPerson
        ? [
            {
              id: 'user',
              enableHiding: false,
              header: t('leave.fields.person'),
              meta: { label: t('leave.fields.person') },
              cell: ({ row }) => <PersonCell person={row.original.user} />,
            } satisfies DataColumn<LeaveRequest>,
          ]
        : []),
      {
        id: 'start_date',
        enableSorting: true,
        enableHiding: false,
        header: t('leave.fields.period'),
        meta: { label: t('leave.fields.period') },
        cell: ({ row }) => (
          <Link
            to="/leave/$requestId"
            params={{ requestId: row.original.id }}
            className="rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            <LeavePeriod request={row.original} />
          </Link>
        ),
      },
      {
        id: 'type',
        header: t('leave.fields.type'),
        meta: { label: t('leave.fields.type') },
        cell: ({ row }) => row.original.leave_type.name,
      },
      {
        id: 'days_count',
        enableSorting: true,
        header: t('leave.fields.days'),
        meta: { label: t('leave.fields.days'), className: 'text-right tabular-nums' },
        cell: ({ row }) => formatDays(row.original.days_count),
      },
      {
        id: 'status',
        header: t('leave.fields.status'),
        meta: { label: t('leave.fields.status') },
        cell: ({ row }) => <RequestStatusBadge status={row.original.status} />,
      },
      {
        id: 'created_at',
        enableSorting: true,
        header: t('leave.fields.createdAt'),
        meta: {
          label: t('leave.fields.createdAt'),
          className: 'whitespace-nowrap text-muted-foreground',
        },
        cell: ({ row }) => formatDateTime(row.original.created_at),
      },
      ...(tab === 'approvals'
        ? [
            {
              id: 'actions',
              enableHiding: false,
              header: () => <span className="sr-only">{t('leave.fields.actions')}</span>,
              meta: { label: t('leave.fields.actions'), className: 'text-right' },
              cell: ({ row }) => {
                const actions = availableRequestActions(row.original, privileged, meId);
                if (!actions.approve) return null;
                const person = row.original.user.name;
                return (
                  <span className="flex justify-end gap-1">
                    <Button
                      size="sm"
                      variant="outline"
                      aria-label={t('leave.actions.approveNamed', { person })}
                      onClick={() => setDeciding({ request: row.original, action: 'approve' })}
                    >
                      <Check />
                      {t('leave.actions.approve')}
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      aria-label={t('leave.actions.rejectNamed', { person })}
                      onClick={() => setDeciding({ request: row.original, action: 'reject' })}
                    >
                      <X />
                    </Button>
                  </span>
                );
              },
            } satisfies DataColumn<LeaveRequest>,
          ]
        : []),
    ],
    [t, showPerson, tab, privileged, meId],
  );

  const statusOptions: FilterOption<RequestStatus>[] = REQUEST_STATUSES.map((status) => ({
    value: status,
    label: t(`hr.status.${status}` as const),
  }));
  const typeOptions: FilterOption<string>[] = (types.data ?? []).map((type) => ({
    value: type.id ?? '',
    label: type.name ?? '',
  }));
  const filtersActive = Boolean(
    (tab !== 'approvals' && search.status) ||
    search.leave_type_id ||
    (tab !== 'mine' && search.user_id) ||
    search.from ||
    search.to,
  );
  const resetFilters = () =>
    setSearch({
      status: undefined,
      leave_type_id: undefined,
      user_id: undefined,
      from: undefined,
      to: undefined,
    });

  const target = deciding?.request;
  return (
    <>
      <DataTable
        tableId={`leave-${tab}`}
        columns={columns}
        data={list.data?.items}
        getRowId={(request) => request.id}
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
            {tab === 'approvals' ? null : (
              <SelectFilter
                label={t('leave.fields.status')}
                value={search.status}
                options={statusOptions}
                onChange={(status) => setSearch({ status })}
              />
            )}
            <SelectFilter
              label={t('leave.fields.type')}
              value={search.leave_type_id}
              options={typeOptions}
              onChange={(leave_type_id) => setSearch({ leave_type_id })}
            />
            {tab !== 'mine' && privileged ? (
              <UserPicker
                value={search.user_id ?? null}
                onChange={(id) => setSearch({ user_id: id ?? undefined })}
                placeholder={t('leave.filters.allPeople')}
                className="w-52"
              />
            ) : null}
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span>{t('leave.filters.from')}</span>
              <DateField
                value={search.from ?? ''}
                max={search.to}
                onChange={(value) => setSearch({ from: value || undefined })}
                aria-label={t('leave.filters.fromLabel')}
                className="h-8 w-36"
              />
              <span>{t('leave.filters.to')}</span>
              <DateField
                value={search.to ?? ''}
                min={search.from}
                onChange={(value) => setSearch({ to: value || undefined })}
                aria-label={t('leave.filters.toLabel')}
                className="h-8 w-36"
              />
            </div>
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={CalendarDays}
            title={filtersActive ? t('leave.emptyFiltered') : t(`leave.empty.${tab}` as const)}
            description={
              filtersActive ? t('leave.emptyFilteredHint') : t(`leave.emptyHint.${tab}` as const)
            }
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={resetFilters}>
                  {t('filters.reset')}
                </Button>
              ) : undefined
            }
          />
        }
      />
      <DecisionDialog
        open={deciding !== null}
        onOpenChange={(open) => {
          if (!open) setDeciding(null);
        }}
        title={
          target
            ? t(
                deciding.action === 'approve'
                  ? 'leave.actions.approveTitle'
                  : 'leave.actions.rejectTitle',
                { person: target.user.name },
              )
            : ''
        }
        description={
          target
            ? t('leave.actions.decisionDescription', {
                type: target.leave_type.name,
                count: target.days_count,
                days: formatDays(target.days_count),
              })
            : undefined
        }
        confirmLabel={
          deciding?.action === 'reject' ? t('leave.actions.reject') : t('leave.actions.approve')
        }
        tone={deciding?.action === 'reject' ? 'destructive' : 'default'}
        onConfirm={async (comment) => {
          if (!deciding) return;
          await decide.mutateAsync({ id: deciding.request.id, action: deciding.action, comment });
          toast.success(
            t(deciding.action === 'approve' ? 'leave.actions.approved' : 'leave.actions.rejected', {
              person: deciding.request.user.name,
            }),
          );
        }}
      />
    </>
  );
}
