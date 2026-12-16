import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Ban, FileText, Pencil, Trash2, Wallet } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { PersonCell } from '@/features/leave';
import { formatDate, formatDateTime, formatMoney, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  availableSalaryActions,
  useCancelSalary,
  useDeleteSalary,
  useSalary,
  type SalaryDetail,
  type SalaryItem,
} from './payroll-api';
import { SalaryStatusBadge } from './salary-badges';
import { PaySalaryDialog, SalaryFormDialog, SalaryPdfDialog } from './salary-dialogs';

const adminRoute = getRouteApi('/app/payroll/$salaryId');
const mineRoute = getRouteApi('/app/my-payslips/$salaryId');

/** Fiche d'un bulletin (administrateur) : calcul, paiement, PDF. */
export function SalaryPage() {
  const { salaryId } = adminRoute.useParams();
  return <SalarySheet salaryId={salaryId} admin />;
}

/** Un de mes bulletins (payé) : détail et PDF. */
export function MyPayslipPage() {
  const { salaryId } = mineRoute.useParams();
  return <SalarySheet salaryId={salaryId} admin={false} />;
}

function SalarySheet({ salaryId, admin }: { salaryId: string; admin: boolean }) {
  const { t } = useTranslation();
  const salary = useSalary(salaryId);
  const data = salary.data;

  return (
    <Page
      title={
        data ? t('payroll.sheet.title', { month: data.month_label }) : t('payroll.sheet.fallback')
      }
      description={data?.employee?.name}
      actions={data ? <SalaryActionBar salary={data} admin={admin} /> : null}
    >
      <Button asChild variant="ghost" size="sm" className="-mt-4">
        {admin ? (
          <Link to="/payroll">
            <ArrowLeft />
            {t('payroll.sheet.back')}
          </Link>
        ) : (
          <Link to="/my-payslips">
            <ArrowLeft />
            {t('payroll.mine.back')}
          </Link>
        )}
      </Button>
      {salary.isPending ? (
        <LoadingState />
      ) : salary.isError ? (
        <ErrorState error={salary.error} onRetry={() => void salary.refetch()} />
      ) : (
        <SalaryBody salary={salary.data} admin={admin} />
      )}
    </Page>
  );
}

type DialogName = 'pay' | 'edit' | 'pdf' | 'cancel' | 'remove';

function SalaryActionBar({ salary, admin }: { salary: SalaryDetail; admin: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const cancel = useCancelSalary();
  const remove = useDeleteSalary();
  const actions = availableSalaryActions(salary);
  const close = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const name = salary.employee?.name ?? '';

  return (
    <div className="flex flex-wrap items-center gap-2">
      {admin && actions.pay ? (
        <Button onClick={() => setDialog('pay')}>
          <Wallet />
          {t('payroll.actions.pay')}
        </Button>
      ) : null}
      <Button variant="outline" onClick={() => setDialog('pdf')}>
        <FileText />
        {t('payroll.actions.pdf')}
      </Button>
      {admin && actions.edit ? (
        <Button variant="outline" onClick={() => setDialog('edit')}>
          <Pencil />
          {t('payroll.actions.edit')}
        </Button>
      ) : null}
      {admin && actions.cancel ? (
        <Button variant="outline" onClick={() => setDialog('cancel')}>
          <Ban />
          {t('payroll.actions.cancel')}
        </Button>
      ) : null}
      {admin && actions.remove ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('payroll.actions.removeNamed', { name, month: salary.month_label })}
          onClick={() => setDialog('remove')}
        >
          <Trash2 />
        </Button>
      ) : null}

      <SalaryPdfDialog open={dialog === 'pdf'} onOpenChange={close} salary={salary} />
      {admin ? (
        <>
          <PaySalaryDialog open={dialog === 'pay'} onOpenChange={close} salary={salary} />
          <SalaryFormDialog open={dialog === 'edit'} onOpenChange={close} salary={salary} />
          <ConfirmDialog
            open={dialog === 'cancel'}
            onOpenChange={close}
            title={t('payroll.actions.cancelTitle', { name, month: salary.month_label })}
            description={t('payroll.actions.cancelDescription')}
            confirmLabel={t('payroll.actions.cancel')}
            tone="destructive"
            onConfirm={async () => {
              await cancel.mutateAsync(salary.id);
              toast.success(t('payroll.actions.cancelled'));
            }}
          />
          <ConfirmDialog
            open={dialog === 'remove'}
            onOpenChange={close}
            title={t('payroll.actions.removeTitle', { name, month: salary.month_label })}
            description={t('payroll.actions.removeDescription')}
            confirmLabel={t('payroll.actions.remove')}
            tone="destructive"
            onConfirm={async () => {
              await remove.mutateAsync(salary.id);
              toast.success(t('payroll.actions.removed'));
              void navigate({ to: '/payroll' });
            }}
          />
        </>
      ) : null}
    </div>
  );
}

function SalaryBody({ salary, admin }: { salary: SalaryDetail; admin: boolean }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, salary.currency);
  const earnings = salary.items.filter((item) => item.type === 'earning');
  const deductions = salary.items.filter((item) => item.type === 'deduction');

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_20rem]">
      <div className="space-y-4">
        <Section title={t('payroll.sheet.earnings')}>
          <LinesTable
            lines={[
              {
                key: 'base',
                code: 'BASE',
                label: t('payroll.fields.baseSalary'),
                base: null,
                rate: null,
                amount: salary.base_salary,
                manual: false,
              },
              ...earnings.map(toRow),
            ]}
            total={{ label: t('payroll.fields.gross'), amount: salary.gross_salary }}
            money={money}
          />
        </Section>
        <Section title={t('payroll.sheet.deductions')}>
          {deductions.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('payroll.sheet.noDeduction')}</p>
          ) : (
            <LinesTable
              lines={deductions.map(toRow)}
              total={{ label: t('payroll.fields.deductions'), amount: salary.total_deductions }}
              money={money}
            />
          )}
        </Section>
      </div>
      <div className="space-y-4">
        <Section title={t('payroll.fields.net')}>
          <p className="text-2xl font-semibold tabular-nums">{money(salary.net_salary)}</p>
          <DetailList
            items={[
              {
                label: t('payroll.fields.status'),
                value: <SalaryStatusBadge status={salary.status} />,
              },
              ...(salary.employee
                ? [
                    {
                      label: t('payroll.fields.employee'),
                      value: <PersonCell person={salary.employee} />,
                    },
                    ...(salary.employee.matricule
                      ? [{ label: t('payroll.fields.matricule'), value: salary.employee.matricule }]
                      : []),
                  ]
                : []),
              { label: t('payroll.fields.month'), value: salary.month_label },
              { label: t('payroll.fields.dependents'), value: String(salary.dependents_count) },
              ...(salary.payment_date
                ? [
                    { label: t('payroll.fields.paidOn'), value: formatDate(salary.payment_date) },
                    {
                      label: t('payroll.pay.method'),
                      value: salary.payment_method
                        ? t(`payroll.methods.${salary.payment_method}` as const)
                        : '—',
                    },
                  ]
                : []),
              ...(admin && salary.notes
                ? [{ label: t('payroll.fields.notes'), value: salary.notes }]
                : []),
              { label: t('payroll.fields.updatedAt'), value: formatDateTime(salary.updated_at) },
            ]}
          />
        </Section>
      </div>
    </div>
  );
}

interface Row {
  key: string;
  code: string;
  label: string;
  base: number | null;
  rate: number | null;
  amount: number;
  manual: boolean;
}
const toRow = (item: SalaryItem): Row => ({
  key: item.id,
  code: item.code,
  label: item.label,
  base: item.base_amount,
  rate: item.rate,
  amount: item.amount,
  manual: item.is_manual,
});

function LinesTable({
  lines,
  total,
  money,
}: {
  lines: Row[];
  total: { label: string; amount: number };
  money: (value: number) => string;
}) {
  const { t } = useTranslation();
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs text-muted-foreground">
          <tr>
            <th scope="col" className="py-1.5 pr-2 font-medium">
              {t('payroll.lines.label')}
            </th>
            <th scope="col" className="py-1.5 pr-2 text-right font-medium">
              {t('payroll.lines.base')}
            </th>
            <th scope="col" className="py-1.5 pr-2 text-right font-medium">
              {t('payroll.lines.rate')}
            </th>
            <th scope="col" className="py-1.5 text-right font-medium">
              {t('payroll.lines.amount')}
            </th>
          </tr>
        </thead>
        <tbody>
          {lines.map((line) => (
            <tr key={line.key} className="border-t border-border">
              <td className="py-1.5 pr-2">
                {line.label}
                <span className="ml-1.5 text-xs text-muted-foreground">
                  {line.code}
                  {line.manual ? ` · ${t('payroll.lines.manual')}` : ''}
                </span>
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums text-muted-foreground">
                {line.base === null ? '' : money(line.base)}
              </td>
              <td className="py-1.5 pr-2 text-right tabular-nums text-muted-foreground">
                {line.rate === null ? '' : formatPercent(line.rate, 2)}
              </td>
              <td className="py-1.5 text-right tabular-nums">{money(line.amount)}</td>
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr className={cn('border-t-2 border-border font-semibold')}>
            <th scope="row" colSpan={3} className="py-2 pr-2 text-left">
              {total.label}
            </th>
            <td className="py-2 text-right tabular-nums">{money(total.amount)}</td>
          </tr>
        </tfoot>
      </table>
    </div>
  );
}
