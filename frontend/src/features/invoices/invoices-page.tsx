import { useMemo } from 'react';
import { getRouteApi, Link } from '@tanstack/react-router';
import { FilePlus2, FileText, Plus } from 'lucide-react';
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
import { ClientPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { formatDate, formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DocumentTypeLabel, InvoiceStatusBadge } from './invoice-badges';
import {
  DOCUMENT_STATUSES,
  useInvoicesList,
  type CurrencyTotals,
  type DocumentStatus,
  type Invoice,
} from './invoices-api';
import { INVOICE_TABS, type InvoiceTab, type InvoicesSearch } from './invoices-search';

const route = getRouteApi('/app/invoices');

const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

type PaymentFilter = 'unpaid' | 'overdue';

export function InvoicesPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const navigate = route.useNavigate();
  const canCreate = useCan('POST /invoices');
  const tab: InvoiceTab = search.tab ?? 'invoice';

  const listQuery = {
    page: search.page,
    per_page: search.per_page,
    q: search.q,
    sort: search.sort,
    type: tab === 'all' ? undefined : [tab],
    status: search.status ? [search.status] : undefined,
    client_id: search.client_id,
    issue_from: search.issue_from,
    issue_to: search.issue_to,
    unpaid: search.unpaid,
    overdue: search.overdue,
  };
  const list = useInvoicesList(listQuery);

  const setSearch = (patch: Partial<InvoicesSearch>, keepPage = false) =>
    void navigate({
      search: (previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }),
      replace: true,
    });

  const paymentFilter: PaymentFilter | undefined = search.overdue
    ? 'overdue'
    : search.unpaid
      ? 'unpaid'
      : undefined;
  const filtersActive = Boolean(
    search.q ||
    search.status ||
    search.client_id ||
    search.issue_from ||
    search.issue_to ||
    paymentFilter,
  );
  const resetFilters = () =>
    setSearch({
      q: undefined,
      status: undefined,
      client_id: undefined,
      issue_from: undefined,
      issue_to: undefined,
      unpaid: undefined,
      overdue: undefined,
    });

  const columns = useMemo<DataColumn<Invoice>[]>(
    () => [
      {
        id: 'invoice_number',
        enableSorting: true,
        enableHiding: false,
        header: t('invoices.fields.number'),
        meta: { label: t('invoices.fields.number'), className: 'whitespace-nowrap' },
        cell: ({ row }) => (
          <span className="flex flex-col">
            <Link
              to="/invoices/$invoiceId"
              params={{ invoiceId: row.original.id }}
              className={cn(
                'rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring',
                row.original.invoice_number ? 'text-foreground' : 'text-muted-foreground italic',
              )}
            >
              {row.original.invoice_number ?? t('invoices.draftNumber')}
            </Link>
            {tab === 'all' ? (
              <span className="text-xs text-muted-foreground">
                <DocumentTypeLabel type={row.original.type} />
              </span>
            ) : null}
          </span>
        ),
      },
      {
        id: 'client',
        header: t('invoices.fields.client'),
        meta: { label: t('invoices.fields.client') },
        cell: ({ row }) =>
          row.original.client ? (
            <Link
              to="/clients/$clientId"
              params={{ clientId: row.original.client.id }}
              className="text-muted-foreground hover:text-foreground hover:underline"
            >
              {row.original.client.company_name}
            </Link>
          ) : null,
      },
      {
        id: 'issue_date',
        enableSorting: true,
        header: t('invoices.fields.issueDate'),
        meta: {
          label: t('invoices.fields.issueDate'),
          className: 'whitespace-nowrap tabular-nums',
        },
        cell: ({ row }) => formatDate(row.original.issue_date),
      },
      {
        id: 'due_date',
        enableSorting: true,
        header: tab === 'quote' ? t('invoices.fields.validUntil') : t('invoices.fields.dueDate'),
        meta: {
          label: tab === 'quote' ? t('invoices.fields.validUntil') : t('invoices.fields.dueDate'),
          className: 'whitespace-nowrap tabular-nums',
        },
        cell: ({ row }) => {
          const date =
            row.original.type === 'quote' ? row.original.valid_until : row.original.due_date;
          return date ? (
            <span className={cn(row.original.is_overdue && 'font-medium text-danger')}>
              {formatDate(date)}
            </span>
          ) : null;
        },
      },
      {
        id: 'status',
        enableSorting: true,
        header: t('invoices.fields.status'),
        meta: { label: t('invoices.fields.status') },
        cell: ({ row }) => <InvoiceStatusBadge doc={row.original} />,
      },
      {
        id: 'total_ttc',
        enableSorting: true,
        header: t('invoices.fields.totalTtc'),
        meta: {
          label: t('invoices.fields.totalTtc'),
          className: 'text-right tabular-nums whitespace-nowrap',
        },
        cell: ({ row }) => formatMoney(row.original.total_ttc, row.original.currency),
      },
      {
        id: 'balance_due',
        header: t('invoices.fields.balanceDue'),
        meta: {
          label: t('invoices.fields.balanceDue'),
          className: 'text-right tabular-nums whitespace-nowrap',
        },
        cell: ({ row }) =>
          row.original.type === 'invoice' && row.original.status !== 'draft' ? (
            <span
              className={cn(row.original.balance_due > 0 ? 'font-medium' : 'text-muted-foreground')}
            >
              {formatMoney(row.original.balance_due, row.original.currency)}
            </span>
          ) : null,
      },
    ],
    [t, tab],
  );

  const statusOptions: FilterOption<DocumentStatus>[] = DOCUMENT_STATUSES.map((status) => ({
    value: status,
    label: t(`invoices.status.${status}` as const),
  }));
  const paymentOptions: FilterOption<PaymentFilter>[] = [
    { value: 'unpaid', label: t('invoices.filters.unpaid') },
    { value: 'overdue', label: t('invoices.filters.overdue') },
  ];

  return (
    <Page
      title={t('invoices.title')}
      description={t('invoices.description')}
      actions={
        <div className="flex flex-wrap items-center gap-2">
          <ExportMenu resource="invoices" filters={listQuery} filtered={filtersActive} />
          <SavedViewsMenu
            resource="invoices"
            search={search}
            onApply={(next, { replace }) =>
              void navigate({ search: next as typeof search, replace })
            }
          />
          {canCreate ? (
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" asChild>
                <Link to="/invoices/new" search={{ type: 'quote' }}>
                  <FilePlus2 />
                  {t('invoices.createQuote')}
                </Link>
              </Button>
              <Button asChild>
                <Link to="/invoices/new" search={{ type: 'invoice' }}>
                  <Plus />
                  {t('invoices.createInvoice')}
                </Link>
              </Button>
            </div>
          ) : null}
        </div>
      }
    >
      <nav
        aria-label={t('invoices.tabs.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {INVOICE_TABS.map((item) => (
          <Link
            key={item}
            from="/invoices"
            to="/invoices"
            search={(previous) => ({
              ...previous,
              tab: item === 'invoice' ? undefined : item,
              page: undefined,
              // Les filtres de paiement ne concernent que les factures.
              ...(item === 'invoice' || item === 'all'
                ? {}
                : { unpaid: undefined, overdue: undefined }),
            })}
            replace
            aria-current={item === tab ? 'page' : undefined}
            className={TAB_CLASS}
          >
            {t(`invoices.tabs.${item}` as const)}
          </Link>
        ))}
      </nav>

      <TotalsByCurrency totals={list.data?.meta.totals} />

      <DataTable
        tableId={`invoices-${tab}`}
        columns={columns}
        data={list.data?.items}
        getRowId={(invoice) => invoice.id}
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
              placeholder={t('invoices.searchPlaceholder')}
            />
            <ClientPicker
              value={search.client_id ?? null}
              onChange={(id) => setSearch({ client_id: id ?? undefined })}
              placeholder={t('invoices.filters.allClients')}
              className="w-56"
            />
            <SelectFilter
              label={t('invoices.fields.status')}
              value={search.status}
              options={statusOptions}
              onChange={(status) => setSearch({ status })}
            />
            {tab === 'invoice' || tab === 'all' ? (
              <SelectFilter
                label={t('invoices.filters.payment')}
                value={paymentFilter}
                options={paymentOptions}
                onChange={(value) =>
                  setSearch({
                    unpaid: value === 'unpaid' || undefined,
                    overdue: value === 'overdue' || undefined,
                  })
                }
              />
            ) : null}
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <span>{t('invoices.filters.issuedFrom')}</span>
              <DateField
                value={search.issue_from ?? ''}
                max={search.issue_to}
                onChange={(value) => setSearch({ issue_from: value || undefined })}
                aria-label={t('invoices.filters.issuedFromLabel')}
                className="h-8 w-36"
              />
              <span>{t('invoices.filters.issuedTo')}</span>
              <DateField
                value={search.issue_to ?? ''}
                min={search.issue_from}
                onChange={(value) => setSearch({ issue_to: value || undefined })}
                aria-label={t('invoices.filters.issuedToLabel')}
                className="h-8 w-36"
              />
            </div>
            <ResetFilters active={filtersActive} onReset={resetFilters} />
          </>
        }
        empty={
          <EmptyState
            icon={FileText}
            title={
              filtersActive ? t('invoices.emptyFiltered') : t(`invoices.empty.${tab}` as const)
            }
            description={filtersActive ? t('invoices.emptyFilteredHint') : t('invoices.emptyHint')}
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

/** Totaux du filtre courant (toutes pages confondues), une carte par devise : jamais additionnées entre elles. */
function TotalsByCurrency({ totals }: { totals: CurrencyTotals[] | undefined }) {
  const { t } = useTranslation();
  if (!totals || totals.length === 0) return null;
  return (
    <section
      aria-label={t('invoices.totals.label')}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3"
    >
      {totals.map((row) => (
        <dl
          key={row.currency}
          className="grid grid-cols-2 gap-x-4 gap-y-1 rounded-lg border border-border bg-card p-4 text-sm"
        >
          <div className="col-span-2 flex items-baseline justify-between">
            <dt className="font-semibold text-foreground">{row.currency}</dt>
            <dd className="text-xs text-muted-foreground">
              {t('invoices.totals.count', { count: row.count })}
            </dd>
          </div>
          <dt className="text-muted-foreground">{t('invoices.totals.totalTtc')}</dt>
          <dd className="text-right font-medium tabular-nums">
            {formatMoney(row.total_ttc, row.currency)}
          </dd>
          <dt className="text-muted-foreground">{t('invoices.totals.paid')}</dt>
          <dd className="text-right tabular-nums">{formatMoney(row.amount_paid, row.currency)}</dd>
          {row.credited_total > 0 ? (
            <>
              <dt className="text-muted-foreground">{t('invoices.totals.credited')}</dt>
              <dd className="text-right tabular-nums">
                {formatMoney(row.credited_total, row.currency)}
              </dd>
            </>
          ) : null}
          <dt className="text-muted-foreground">{t('invoices.totals.balanceDue')}</dt>
          <dd
            className={cn(
              'text-right tabular-nums',
              row.balance_due > 0 ? 'font-semibold text-foreground' : 'text-muted-foreground',
            )}
          >
            {formatMoney(row.balance_due, row.currency)}
          </dd>
        </dl>
      ))}
    </section>
  );
}
