import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link } from '@tanstack/react-router';
import { Banknote, Pencil, Plus, Sparkles } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { DataTable } from '@/components/data/data-table';
import {
  ResetFilters,
  SearchFilter,
  SelectFilter,
  type FilterOption,
} from '@/components/data/filter-bar';
import type { DataColumn } from '@/components/data/table-features';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { MoneyField } from '@/components/forms/money-field';
import { Page } from '@/components/page';
import { UserPicker } from '@/components/pickers/pickers';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { PersonCell, TAB_CLASS } from '@/features/leave';
import { formatMoney, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  SALARY_STATUSES,
  useCompensations,
  usePayrollSummary,
  useSalaries,
  useSetCompensation,
  type Compensation,
  type Salary,
  type SalaryStatus,
  type SalaryTotals,
} from './payroll-api';
import { ExportMenu } from '@/features/imports';
import { amountToText, toAmount } from './payroll-math';
import { PAYROLL_TABS, type PayrollTab } from './payroll-search';
import { RulesTab } from './rules-tab';
import { SalaryStatusBadge } from './salary-badges';
import { currentMonth, GenerateDialog, SalaryFormDialog } from './salary-dialogs';

const route = getRouteApi('/app/payroll');

/** Paie (administrateur) : bulletins, masse salariale, rémunérations, règles de paie. */
export function PayrollPage() {
  const { t } = useTranslation();
  const search = route.useSearch();
  const tab: PayrollTab = search.tab ?? 'salaries';

  return (
    <Page title={t('payroll.title')} description={t('payroll.description')}>
      <nav
        aria-label={t('payroll.tabs.label')}
        className="flex w-fit max-w-full gap-1 overflow-x-auto rounded-lg bg-muted p-1"
      >
        {PAYROLL_TABS.map((item) => (
          <Link
            key={item}
            from="/payroll"
            to="/payroll"
            search={{ tab: item === 'salaries' ? undefined : item }}
            replace
            aria-current={item === tab ? 'page' : undefined}
            className={TAB_CLASS}
          >
            {t(`payroll.tabs.${item}` as const)}
          </Link>
        ))}
      </nav>
      {tab === 'salaries' ? (
        <SalariesTab />
      ) : tab === 'summary' ? (
        <SummaryTab />
      ) : tab === 'compensations' ? (
        <CompensationsTab />
      ) : (
        <RulesTab />
      )}
    </Page>
  );
}

/* ---------- Bulletins ---------- */

interface SalaryFilters {
  page?: number;
  per_page?: number;
  sort?: string;
  q?: string;
  month?: string;
  status?: SalaryStatus;
  user_id?: string;
}

function SalariesTab() {
  const { t } = useTranslation();
  // R13 : filtres dans l'état de l'écran, jamais dans l'URL.
  const [filters, setFilters] = useState<SalaryFilters>({});
  const [dialog, setDialog] = useState<'generate' | 'create' | null>(null);
  const set = (patch: Partial<SalaryFilters>, keepPage = false) =>
    setFilters((previous) => ({ ...previous, ...(keepPage ? {} : { page: undefined }), ...patch }));
  const list = useSalaries(filters);
  const currency = list.data?.meta.totals.currency;

  const columns = useMemo<DataColumn<Salary>[]>(
    () => [
      {
        id: 'employee',
        enableHiding: false,
        header: t('payroll.fields.employee'),
        meta: { label: t('payroll.fields.employee') },
        cell: ({ row }) =>
          row.original.employee ? (
            <Link
              to="/payroll/$salaryId"
              params={{ salaryId: row.original.id }}
              className="rounded-sm outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
            >
              <PersonCell person={row.original.employee} />
            </Link>
          ) : null,
      },
      {
        id: 'month',
        enableSorting: true,
        header: t('payroll.fields.month'),
        meta: { label: t('payroll.fields.month'), className: 'whitespace-nowrap capitalize' },
        cell: ({ row }) => (
          <Link
            to="/payroll/$salaryId"
            params={{ salaryId: row.original.id }}
            className="hover:underline"
          >
            {row.original.month_label}
          </Link>
        ),
      },
      {
        id: 'gross_salary',
        enableSorting: true,
        header: t('payroll.fields.gross'),
        meta: {
          label: t('payroll.fields.gross'),
          className: 'text-right tabular-nums whitespace-nowrap',
        },
        cell: ({ row }) => formatMoney(row.original.gross_salary, currency),
      },
      {
        id: 'total_deductions',
        header: t('payroll.fields.deductions'),
        meta: {
          label: t('payroll.fields.deductions'),
          className: 'text-right tabular-nums whitespace-nowrap text-muted-foreground',
        },
        cell: ({ row }) => formatMoney(row.original.total_deductions, currency),
      },
      {
        id: 'net_salary',
        enableSorting: true,
        header: t('payroll.fields.net'),
        meta: {
          label: t('payroll.fields.net'),
          className: 'text-right tabular-nums whitespace-nowrap',
        },
        cell: ({ row }) => (
          <span
            className={cn(
              'font-medium',
              row.original.status === 'cancelled' && 'text-muted-foreground line-through',
            )}
          >
            {formatMoney(row.original.net_salary, currency)}
          </span>
        ),
      },
      {
        id: 'status',
        enableSorting: true,
        header: t('payroll.fields.status'),
        meta: { label: t('payroll.fields.status') },
        cell: ({ row }) => <SalaryStatusBadge status={row.original.status} />,
      },
    ],
    [t, currency],
  );

  const statusOptions: FilterOption<SalaryStatus>[] = SALARY_STATUSES.map((status) => ({
    value: status,
    label: t(`payroll.status.${status}` as const),
  }));
  const filtersActive = Boolean(filters.q || filters.month || filters.status || filters.user_id);
  const reset = () =>
    set({ q: undefined, month: undefined, status: undefined, user_id: undefined });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap justify-end gap-2">
        <ExportMenu resource="salaries" filters={filters} filtered={filtersActive} />
        <Button variant="outline" onClick={() => setDialog('create')}>
          <Plus />
          {t('payroll.actions.create')}
        </Button>
        <Button onClick={() => setDialog('generate')}>
          <Sparkles />
          {t('payroll.actions.generate')}
        </Button>
      </div>
      <TotalsCards totals={list.data?.meta.totals} />
      <DataTable
        tableId="payroll-salaries"
        columns={columns}
        data={list.data?.items}
        getRowId={(salary) => salary.id}
        meta={list.data?.meta}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        isFetching={list.isFetching && list.isPlaceholderData}
        sort={filters.sort}
        onSortChange={(sort) => set({ sort })}
        onPageChange={(page) => set({ page }, true)}
        onPerPageChange={(per_page) => set({ per_page })}
        toolbar={
          <>
            <SearchFilter
              value={filters.q}
              onChange={(q) => set({ q })}
              placeholder={t('payroll.searchPlaceholder')}
            />
            <Input
              type="month"
              max={currentMonth()}
              value={filters.month ?? ''}
              onChange={(event) => set({ month: event.target.value || undefined })}
              aria-label={t('payroll.filters.month')}
              className="h-8 w-40"
            />
            <SelectFilter
              label={t('payroll.fields.status')}
              value={filters.status}
              options={statusOptions}
              onChange={(status) => set({ status })}
            />
            <UserPicker
              value={filters.user_id ?? null}
              onChange={(id) => set({ user_id: id ?? undefined })}
              placeholder={t('payroll.filters.allPeople')}
              className="w-52"
            />
            <ResetFilters active={filtersActive} onReset={reset} />
          </>
        }
        empty={
          <EmptyState
            icon={Banknote}
            title={filtersActive ? t('payroll.emptyFiltered') : t('payroll.empty')}
            description={filtersActive ? t('payroll.emptyFilteredHint') : t('payroll.emptyHint')}
            action={
              filtersActive ? (
                <Button variant="outline" size="sm" onClick={reset}>
                  {t('filters.reset')}
                </Button>
              ) : (
                <Button size="sm" onClick={() => setDialog('generate')}>
                  {t('payroll.actions.generate')}
                </Button>
              )
            }
          />
        }
      />
      <GenerateDialog
        open={dialog === 'generate'}
        onOpenChange={(open) => !open && setDialog(null)}
        onGenerated={(month) => set({ month, status: undefined, user_id: undefined, q: undefined })}
      />
      <SalaryFormDialog
        open={dialog === 'create'}
        onOpenChange={(open) => !open && setDialog(null)}
      />
    </div>
  );
}

function TotalsCards({ totals }: { totals: SalaryTotals | undefined }) {
  const { t } = useTranslation();
  if (!totals || totals.count === 0) return null;
  const money = (value: number) => formatMoney(value, totals.currency);
  const cards = [
    {
      label: t('payroll.totals.net'),
      value: money(totals.net),
      hint: t('payroll.totals.count', { count: totals.count }),
    },
    {
      label: t('payroll.totals.pending'),
      value: money(totals.pending_net),
      warn: totals.pending_net > 0,
    },
    { label: t('payroll.totals.paid'), value: money(totals.paid_net) },
    {
      label: t('payroll.totals.gross'),
      value: money(totals.gross),
      hint: t('payroll.totals.deductions', { amount: money(totals.deductions) }),
    },
  ];
  return (
    <section
      aria-label={t('payroll.totals.label')}
      className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
    >
      {cards.map((card) => (
        <div key={card.label} className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{card.label}</p>
          <p className={cn('mt-1 text-lg font-semibold tabular-nums', card.warn && 'text-warning')}>
            {card.value}
          </p>
          {card.hint ? <p className="text-xs text-muted-foreground">{card.hint}</p> : null}
        </div>
      ))}
    </section>
  );
}

/* ---------- Masse salariale ---------- */

const WINDOWS = [6, 12, 24] as const;

function SummaryTab() {
  const { t, i18n } = useTranslation();
  const [months, setMonths] = useState<(typeof WINDOWS)[number]>(12);
  const summary = usePayrollSummary(undefined, months);
  const monthFormat = new Intl.DateTimeFormat(i18n.language, {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  });
  const label = (month: string) => monthFormat.format(new Date(`${month}-01T00:00:00Z`));

  return (
    <section aria-label={t('payroll.summary.label')} className="space-y-4">
      <fieldset className="flex w-fit gap-1 rounded-lg bg-muted p-1">
        <legend className="sr-only">{t('payroll.summary.window')}</legend>
        {WINDOWS.map((item) => (
          <button
            key={item}
            type="button"
            aria-current={item === months ? 'page' : undefined}
            className={TAB_CLASS}
            onClick={() => setMonths(item)}
          >
            {t('payroll.summary.months', { count: item })}
          </button>
        ))}
      </fieldset>
      {summary.isPending ? (
        <LoadingState />
      ) : summary.isError ? (
        <ErrorState error={summary.error} onRetry={() => void summary.refetch()} />
      ) : (
        <SummaryTable data={summary.data} label={label} />
      )}
    </section>
  );
}

function SummaryTable({
  data,
  label,
}: {
  data: NonNullable<ReturnType<typeof usePayrollSummary>['data']>;
  label: (month: string) => string;
}) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, data.currency);
  const total = data.months.reduce(
    (sum, month) => ({ net: sum.net + month.net, gross: sum.gross + month.gross }),
    { net: 0, gross: 0 },
  );
  const rows = [...data.months].reverse();
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-2">
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{t('payroll.summary.totalNet')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{money(total.net)}</p>
          <p className="text-xs text-muted-foreground">
            {t('payroll.summary.range', { from: label(data.from), to: label(data.to) })}
          </p>
        </div>
        <div className="rounded-lg border border-border bg-card p-4">
          <p className="text-xs text-muted-foreground">{t('payroll.summary.totalGross')}</p>
          <p className="mt-1 text-lg font-semibold tabular-nums">{money(total.gross)}</p>
        </div>
      </div>
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full text-sm">
          <caption className="sr-only">{t('payroll.summary.label')}</caption>
          <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
            <tr>
              {[
                ['month', ''],
                ['count', 'text-right'],
                ['gross', 'text-right'],
                ['deductions', 'text-right'],
                ['net', 'text-right'],
                ['paid', 'text-right'],
                ['pending', 'text-right'],
                ['change', 'text-right'],
              ].map(([key, align]) => (
                <th key={key} scope="col" className={cn('px-3 py-2 font-medium', align)}>
                  {t(`payroll.summary.columns.${key}` as 'payroll.summary.columns.month')}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.month} className="border-t border-border">
                <th scope="row" className="px-3 py-2 text-left font-medium capitalize">
                  {label(row.month)}
                </th>
                <td className="px-3 py-2 text-right tabular-nums">{row.count}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.gross)}</td>
                <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                  {money(row.deductions)}
                </td>
                <td className="px-3 py-2 text-right font-medium tabular-nums">{money(row.net)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{money(row.paid_net)}</td>
                <td
                  className={cn(
                    'px-3 py-2 text-right tabular-nums',
                    row.pending_net > 0 && 'text-warning',
                  )}
                >
                  {money(row.pending_net)}
                </td>
                <td
                  className={cn(
                    'px-3 py-2 text-right tabular-nums',
                    row.net_change_percent !== null && row.net_change_percent > 0 && 'text-danger',
                    row.net_change_percent !== null && row.net_change_percent < 0 && 'text-success',
                  )}
                >
                  {row.net_change_percent === null
                    ? '—'
                    : `${row.net_change_percent > 0 ? '+' : ''}${formatNumber(row.net_change_percent, { maximumFractionDigits: 1 })} %`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">{t('payroll.summary.hint')}</p>
    </>
  );
}

/* ---------- Rémunérations ---------- */

function CompensationsTab() {
  const { t } = useTranslation();
  const [q, setQ] = useState<string | undefined>();
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState<Compensation | null>(null);
  const list = useCompensations(q, page);

  const columns = useMemo<DataColumn<Compensation>[]>(
    () => [
      {
        id: 'name',
        enableHiding: false,
        header: t('payroll.fields.employee'),
        meta: { label: t('payroll.fields.employee') },
        cell: ({ row }) => (
          <PersonCell
            person={{
              id: row.original.user_id,
              name: row.original.name,
              avatar_url: row.original.avatar_url,
              job_title: row.original.job_title,
            }}
          />
        ),
      },
      {
        id: 'matricule',
        header: t('payroll.fields.matricule'),
        meta: { label: t('payroll.fields.matricule'), className: 'text-muted-foreground' },
        cell: ({ row }) => row.original.matricule ?? '—',
      },
      {
        id: 'base_salary',
        header: t('payroll.fields.baseSalary'),
        meta: { label: t('payroll.fields.baseSalary'), className: 'text-right tabular-nums' },
        cell: ({ row }) =>
          row.original.base_salary === null ? (
            <span className="text-warning">{t('payroll.compensations.missing')}</span>
          ) : (
            formatMoney(row.original.base_salary)
          ),
      },
      {
        id: 'dependents_count',
        header: t('payroll.fields.dependents'),
        meta: { label: t('payroll.fields.dependents'), className: 'text-right tabular-nums' },
        cell: ({ row }) => row.original.dependents_count,
      },
      {
        id: 'actions',
        enableHiding: false,
        header: () => <span className="sr-only">{t('payroll.fields.actions')}</span>,
        meta: { label: t('payroll.fields.actions'), className: 'text-right' },
        cell: ({ row }) => (
          <Button
            variant="ghost"
            size="sm"
            aria-label={t('payroll.compensations.editNamed', { name: row.original.name })}
            onClick={() => setEditing(row.original)}
          >
            <Pencil />
            {t('payroll.compensations.edit')}
          </Button>
        ),
      },
    ],
    [t],
  );

  return (
    <section aria-label={t('payroll.tabs.compensations')} className="space-y-4">
      <p className="text-sm text-muted-foreground">{t('payroll.compensations.hint')}</p>
      <DataTable
        tableId="payroll-compensations"
        columns={columns}
        data={list.data?.items}
        getRowId={(row) => row.user_id}
        meta={list.data?.meta}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        isFetching={list.isFetching && list.isPlaceholderData}
        sort={undefined}
        onSortChange={() => undefined}
        onPageChange={setPage}
        toolbar={
          <SearchFilter
            value={q}
            onChange={(value) => {
              setQ(value);
              setPage(1);
            }}
            placeholder={t('payroll.compensations.search')}
          />
        }
        empty={<EmptyState icon={Banknote} title={t('payroll.compensations.empty')} />}
      />
      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-sm">
          {editing ? <CompensationForm person={editing} onClose={() => setEditing(null)} /> : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function CompensationForm({ person, onClose }: { person: Compensation; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSetCompensation();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = z.object({
    base_salary: z
      .string()
      .refine(
        (value) => !value.trim() || toAmount(value) !== null,
        t('payroll.lines.amountInvalid'),
      ),
    dependents_count: z
      .string()
      .trim()
      .regex(/^\d{1,2}$/, t('payroll.fields.dependentsInvalid')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      base_salary: amountToText(person.base_salary),
      dependents_count: String(person.dependents_count),
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync({
        userId: person.user_id,
        body: {
          base_salary: toAmount(values.base_salary),
          dependents_count: Number(values.dependents_count),
        },
      });
      toast.success(t('payroll.compensations.saved', { name: person.name }));
      onClose();
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('payroll.compensations.editTitle', { name: person.name })}</DialogTitle>
        <DialogDescription>{t('payroll.compensations.editDescription')}</DialogDescription>
      </DialogHeader>
      <Controller
        control={form.control}
        name="base_salary"
        render={({ field }) => (
          <Field
            label={t('payroll.fields.baseSalary')}
            description={t('payroll.compensations.baseHint')}
            error={errors.base_salary?.message}
          >
            {(control) => <MoneyField {...control} value={field.value} onChange={field.onChange} />}
          </Field>
        )}
      />
      <Field
        label={t('payroll.fields.dependents')}
        error={errors.dependents_count?.message}
        required
      >
        {(control) => (
          <Input {...control} inputMode="numeric" {...form.register('dependents_count')} />
        )}
      </Field>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
