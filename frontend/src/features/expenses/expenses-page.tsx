import { useMemo } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Paperclip, Plus, Repeat, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { DateField } from '@/components/forms/date-field';
import { Page } from '@/components/page';
import { ExportMenu } from '@/features/imports';
import { SavedViewsMenu } from '@/features/shortcuts';
import { ProjectPicker, UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { ExpenseStatusBadge } from './expense-badges';
import {
  EXPENSE_STATUSES,
  useExpenseCategories,
  useExpensesList,
  type Expense,
  type ExpenseStatus,
  type ExpenseTotals,
} from './expenses-api';
import { EXPENSE_TABS, type ExpenseTab, type ExpensesSearch } from './expenses-search';

const route = getRouteApi('/app/expenses');

const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

type ReceiptFilter = 'with' | 'without';

export function ExpensesPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const canCreate = useCan('POST /expenses');
  /** Admin et manager : toutes les dépenses ; un collaborateur ne voit que ses notes de frais. */
  const privileged = useCan('POST /expenses/{id}/validate');
  const tab: ExpenseTab = privileged ? (search.tab ?? 'all') : 'all';
  const categories = useExpenseCategories();

  const listQuery = {
    page: search.page,
    per_page: search.per_page,
    q: search.q,
    sort: search.sort,
    status: search.status ? [search.status] : undefined,
    category_id: search.category_id,
    project_id: search.project_id,
    user_id: privileged ? search.user_id : undefined,
    date_from: search.date_from,
    date_to: search.date_to,
    overdue: search.overdue,
    has_receipt: search.has_receipt,
    awaiting_validation: tab === 'to_validate' ? true : undefined,
    recurring: tab === 'recurring' ? true : undefined,
  };
  const list = useExpensesList(listQuery);

  const setSearch = (patch: Partial<ExpensesSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const receiptFilter: ReceiptFilter | undefined =
    search.has_receipt === undefined ? undefined : search.has_receipt ? 'with' : 'without';
  const filtersActive = Boolean(
    search.q ||
    search.status ||
    search.category_id ||
    search.project_id ||
    search.user_id ||
    search.date_from ||
    search.date_to ||
    search.overdue ||
    receiptFilter,
  );
  const resetFilters = () =>
    setSearch({
      q: undefined,
      status: undefined,
      category_id: undefined,
      project_id: undefined,
      user_id: undefined,
      date_from: undefined,
      date_to: undefined,
      overdue: undefined,
      has_receipt: undefined,
    });

  const currency = list.data?.meta.totals.currency;
  const columns = useMemo<DataColumn<Expense>[]>(
    () => [
      {
        id: 'expense_date',
        enableSorting: true,
        header: t('expenses.fields.date'),
        meta: { label: t('expenses.fields.date'), className: 'whitespace-nowrap tabular-nums' },
        cell: ({ row }) => formatDate(row.original.expense_date),
      },
      {
        id: 'title',
        enableSorting: true,
        enableHiding: false,
        header: t('expenses.fields.title'),
        meta: { label: t('expenses.fields.title') },
        cell: ({ row }) => (
          <span className="flex min-w-0 flex-col">
            <Link
              to="/expenses/$expenseId"
              params={{ expenseId: row.original.id }}
              className="flex items-center gap-1.5 rounded-sm font-medium text-foreground outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              {row.original.title}
              {row.original.is_recurring ? (
                <Repeat
                  className="size-3.5 text-muted-foreground"
                  aria-label={t('expenses.recurringTemplate')}
                />
              ) : null}
              {row.original.has_receipt ? (
                <Paperclip
                  className="size-3.5 text-muted-foreground"
                  aria-label={t('expenses.receipt.attached')}
                />
              ) : null}
            </Link>
            <span className="truncate text-xs text-muted-foreground">
              {row.original.supplier_name}
            </span>
          </span>
        ),
      },
      {
        id: 'user',
        header: t('expenses.fields.user'),
        meta: { label: t('expenses.fields.user') },
        cell: ({ row }) =>
          row.original.user ? (
            row.original.user.name
          ) : (
            <span className="text-muted-foreground">{t('expenses.company')}</span>
          ),
      },
      {
        id: 'category',
        header: t('expenses.fields.category'),
        meta: { label: t('expenses.fields.category') },
        cell: ({ row }) => row.original.category?.name ?? null,
      },
      {
        id: 'project',
        header: t('expenses.fields.project'),
        meta: { label: t('expenses.fields.project') },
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
        header: t('expenses.fields.status'),
        meta: { label: t('expenses.fields.status') },
        cell: ({ row }) => <ExpenseStatusBadge expense={row.original} />,
      },
      {
        id: 'amount_ttc',
        enableSorting: true,
        header: t('expenses.fields.amountTtc'),
        meta: {
          label: t('expenses.fields.amountTtc'),
          className: 'text-right tabular-nums whitespace-nowrap',
        },
        cell: ({ row }) => (
          <span
            className={cn(
              row.original.status === 'cancelled' && 'text-muted-foreground line-through',
            )}
          >
            {formatMoney(row.original.amount_ttc, currency)}
          </span>
        ),
      },
    ],
    [t, currency],
  );

  const statusOptions: FilterOption<ExpenseStatus>[] = EXPENSE_STATUSES.map((status) => ({
    value: status,
    label: t(`expenses.status.${status}` as const),
  }));
  const categoryOptions: FilterOption<string>[] = (categories.data ?? []).map((category) => ({
    value: category.id ?? '',
    label: category.name ?? '',
  }));
  const receiptOptions: FilterOption<ReceiptFilter>[] = [
    { value: 'with', label: t('expenses.filters.withReceipt') },
    { value: 'without', label: t('expenses.filters.withoutReceipt') },
  ];

  return (
    <Page
      title={privileged ? t('expenses.title') : t('expenses.titleMine')}
      description={privileged ? t('expenses.description') : t('expenses.descriptionMine')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu resource="expenses" filters={listQuery} filtered={filtersActive} />
          <SavedViewsMenu
            resource="expenses"
            search={search}
            onApply={(next, { replace }) =>
              void navigate({ search: next as typeof search, replace })
            }
          />
          {canCreate ? (
            <Button asChild>
              <Link to="/expenses/new">
                <Plus />
                {privileged ? t('expenses.create') : t('expenses.createClaim')}
              </Link>
            </Button>
          ) : null}
        </div>
      }
    >
      {privileged ? (
        <nav
          aria-label={t('expenses.tabs.label')}
          className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
        >
          {EXPENSE_TABS.map((item) => (
            <Link
              key={item}
              from="/expenses"
              to="/expenses"
              search={(previous) => ({
                ...previous,
                tab: item === 'all' ? undefined : item,
                page: undefined,
              })}
              replace
              aria-current={item === tab ? 'page' : undefined}
              className={TAB_CLASS}
            >
              {t(`expenses.tabs.${item}` as const)}
            </Link>
          ))}
        </nav>
      ) : null}

      <TotalsCards totals={list.data?.meta.totals} />

      <DataTable
        tableId={`expenses-${tab}`}
        columns={columns}
        data={list.data?.items}
        getRowId={(expense) => expense.id}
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
              placeholder={t('expenses.searchPlaceholder')}
            />
            {tab === 'to_validate' ? null : (
              <SelectFilter
                label={t('expenses.fields.status')}
                value={search.status}
                options={statusOptions}
                onChange={(status) => setSearch({ status })}
              />
            )}
            <SelectFilter
              label={t('expenses.fields.category')}
              value={search.category_id}
              options={categoryOptions}
              onChange={(category_id) => setSearch({ category_id })}
            />
            <SelectFilter
              label={t('expenses.filters.receipt')}
              value={receiptFilter}
              options={receiptOptions}
              onChange={(value) =>
                setSearch({ has_receipt: value === undefined ? undefined : value === 'with' })
              }
            />
            <ProjectPicker
              value={search.project_id ?? null}
              onChange={(id) => setSearch({ project_id: id ?? undefined })}
              placeholder={t('expenses.filters.allProjects')}
              className="w-52"
            />
            {privileged ? (
              <UserPicker
                value={search.user_id ?? null}
                onChange={(id) => setSearch({ user_id: id ?? undefined })}
                placeholder={t('expenses.filters.allPeople')}
                className="w-52"
              />
            ) : null}
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span>{t('expenses.filters.from')}</span>
              <DateField
                value={search.date_from ?? ''}
                max={search.date_to}
                onChange={(value) => setSearch({ date_from: value || undefined })}
                aria-label={t('expenses.filters.fromLabel')}
                className="h-8 w-36"
              />
              <span>{t('expenses.filters.to')}</span>
              <DateField
                value={search.date_to ?? ''}
                min={search.date_from}
                onChange={(value) => setSearch({ date_to: value || undefined })}
                aria-label={t('expenses.filters.toLabel')}
                className="h-8 w-36"
              />
            </div>
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={Wallet}
            title={
              filtersActive ? t('expenses.emptyFiltered') : t(`expenses.empty.${tab}` as const)
            }
            description={
              filtersActive
                ? t('expenses.emptyFilteredHint')
                : privileged
                  ? t('expenses.emptyHint')
                  : t('expenses.emptyHintMine')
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
    </Page>
  );
}

/** Totaux du filtre courant, toutes pages confondues (les annulées sont exclues des montants). */
function TotalsCards({ totals }: { totals: ExpenseTotals | undefined }) {
  const { t } = useTranslation();
  if (!totals || totals.count === 0) return null;
  const money = (value: number) => formatMoney(value, totals.currency);
  const cards = [
    {
      label: t('expenses.totals.totalTtc'),
      value: money(totals.total_ttc),
      hint: t('expenses.totals.count', { count: totals.count }),
    },
    {
      label: t('expenses.totals.pending'),
      value: money(totals.pending_ttc),
      tone: totals.pending_ttc > 0 ? 'warning' : undefined,
    },
    { label: t('expenses.totals.paid'), value: money(totals.paid_ttc) },
    {
      label: t('expenses.totals.vat'),
      value: money(totals.total_vat),
      hint: t('expenses.totals.ht', { amount: money(totals.total_ht) }),
    },
  ] as const;
  return (
    <section
      aria-label={t('expenses.totals.label')}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <div key={card.label} className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{card.label}</p>
          <p
            className={cn(
              'mt-1 text-lg font-semibold tabular-nums',
              'tone' in card && card.tone === 'warning' && 'text-warning',
            )}
          >
            {card.value}
          </p>
          {'hint' in card ? <p className="text-xs text-muted-foreground">{card.hint}</p> : null}
        </div>
      ))}
    </section>
  );
}
