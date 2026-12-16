import { useMemo, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { DataTable } from '@/components/data/data-table';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';
import type { DataColumn } from '@/components/data/table-features';
import { Page } from '@/components/page';
import { EmptyState } from '@/components/states/empty-state';
import { formatDate, formatMoney } from '@/lib/format';
import { useMySalaries, type Salary } from './payroll-api';

/** Mes bulletins : ceux qui sont payés (un bulletin en attente peut encore changer). */
export function MyPayslipsPage() {
  const { t } = useTranslation();
  // R13 : pagination dans l'état de l'écran, pas dans l'URL.
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(DEFAULT_PER_PAGE);
  const list = useMySalaries(page, perPage);

  const columns = useMemo<DataColumn<Salary>[]>(
    () => [
      {
        id: 'month',
        enableHiding: false,
        header: t('payroll.fields.month'),
        meta: { label: t('payroll.fields.month'), className: 'capitalize' },
        cell: ({ row }) => (
          <Link
            to="/my-payslips/$salaryId"
            params={{ salaryId: row.original.id }}
            className="rounded-sm font-medium outline-none hover:underline focus-visible:ring-2 focus-visible:ring-ring"
          >
            {row.original.month_label}
          </Link>
        ),
      },
      {
        id: 'gross_salary',
        header: t('payroll.fields.gross'),
        meta: { label: t('payroll.fields.gross'), className: 'text-right tabular-nums' },
        cell: ({ row }) => formatMoney(row.original.gross_salary),
      },
      {
        id: 'net_salary',
        header: t('payroll.fields.net'),
        meta: { label: t('payroll.fields.net'), className: 'text-right font-medium tabular-nums' },
        cell: ({ row }) => formatMoney(row.original.net_salary),
      },
      {
        id: 'payment_date',
        header: t('payroll.fields.paidOn'),
        meta: { label: t('payroll.fields.paidOn'), className: 'text-muted-foreground' },
        cell: ({ row }) => formatDate(row.original.payment_date),
      },
    ],
    [t],
  );

  return (
    <Page title={t('payroll.mine.title')} description={t('payroll.mine.description')}>
      <DataTable
        tableId="my-payslips"
        columns={columns}
        data={list.data?.items}
        getRowId={(salary) => salary.id}
        meta={list.data?.meta}
        status={list.status}
        error={list.error}
        onRetry={() => void list.refetch()}
        isFetching={list.isFetching && list.isPlaceholderData}
        sort={undefined}
        onSortChange={() => undefined}
        onPageChange={setPage}
        onPerPageChange={(value) => {
          setPerPage(value);
          setPage(1);
        }}
        empty={
          <EmptyState
            icon={Wallet}
            title={t('payroll.mine.empty')}
            description={t('payroll.mine.emptyHint')}
          />
        }
      />
    </Page>
  );
}
