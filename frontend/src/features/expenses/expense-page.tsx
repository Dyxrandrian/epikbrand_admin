import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  Check,
  Eye,
  FileText,
  Pencil,
  Repeat,
  Trash2,
  Unlink,
  Wallet,
} from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DetailList } from '@/components/data/preview-panel';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCan } from '@/features/auth';
import { useCompanySettings } from '@/features/company';
import { FilePreviewDialog, FileUploader, type StoredFile } from '@/features/files';
import {
  formatBytes,
  formatDate,
  formatDateTime,
  formatMoney,
  formatNumber,
  toCompanyIsoDate,
} from '@/lib/format';
import { useIntentKey } from '@/lib/use-intent-key';
import { cn } from '@/lib/utils';
import { ExpenseStatusBadge } from './expense-badges';
import {
  availableExpenseActions,
  PAYMENT_METHODS,
  useAttachReceipt,
  useDeleteExpense,
  useDetachReceipt,
  useExpense,
  useExpenseTransition,
  usePayExpense,
  type ExpenseDetail,
} from './expenses-api';

const route = getRouteApi('/app/expenses/$expenseId');

type DialogName = 'validate' | 'pay' | 'cancel' | 'remove' | 'detach';

/** Fiche d'une dépense ou d'une note de frais : montants, lignes, justificatif, décisions. */
export function ExpensePage() {
  const { t } = useTranslation();
  const { expenseId } = route.useParams();
  const expense = useExpense(expenseId);
  const settings = useCompanySettings();
  const currency = settings.data?.default_currency ?? undefined;
  const data = expense.data;

  return (
    <Page
      title={data?.title ?? t('expenses.sheet')}
      description={data?.supplier_name}
      actions={data ? <ExpenseActionBar expense={data} /> : null}
    >
      <Button asChild variant="ghost" size="sm" className="-mt-4">
        <Link to="/expenses">
          <ArrowLeft />
          {t('expenses.backToList')}
        </Link>
      </Button>
      {expense.isPending ? (
        <LoadingState />
      ) : expense.isError ? (
        <ErrorState error={expense.error} onRetry={() => void expense.refetch()} />
      ) : (
        <ExpenseBody expense={expense.data} currency={currency} />
      )}
    </Page>
  );
}

/* ---------- Actions ---------- */

function ExpenseActionBar({ expense }: { expense: ExpenseDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const privileged = useCan('POST /expenses/{id}/validate');
  const canDelete = useCan('DELETE /expenses/{id}');
  const transition = useExpenseTransition();
  const remove = useDeleteExpense();
  const actions = availableExpenseActions(expense, privileged);
  const close = (open: boolean) => {
    if (!open) setDialog(null);
  };
  const owner = expense.user?.name ?? t('expenses.company');

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.validate ? (
        <Button onClick={() => setDialog('validate')}>
          <Check />
          {t('expenses.actions.validate')}
        </Button>
      ) : null}
      {actions.pay ? (
        <Button variant={actions.validate ? 'outline' : 'default'} onClick={() => setDialog('pay')}>
          <Wallet />
          {t('expenses.actions.pay')}
        </Button>
      ) : null}
      {actions.edit ? (
        <Button asChild variant="outline">
          <Link to="/expenses/$expenseId/edit" params={{ expenseId: expense.id }}>
            <Pencil />
            {t('expenses.actions.edit')}
          </Link>
        </Button>
      ) : null}
      {actions.cancel ? (
        <Button variant="outline" onClick={() => setDialog('cancel')}>
          <Ban />
          {t('expenses.actions.cancel')}
        </Button>
      ) : null}
      {actions.remove && canDelete ? (
        <Button
          variant="ghost"
          size="icon"
          aria-label={t('expenses.actions.removeNamed', { title: expense.title })}
          onClick={() => setDialog('remove')}
        >
          <Trash2 />
        </Button>
      ) : null}

      <ConfirmDialog
        open={dialog === 'validate'}
        onOpenChange={close}
        title={t('expenses.actions.validateTitle', { title: expense.title })}
        description={t('expenses.actions.validateDescription', {
          person: owner,
          amount: formatMoney(expense.amount_ttc),
        })}
        confirmLabel={t('expenses.actions.validate')}
        onConfirm={async () => {
          await transition.mutateAsync({ id: expense.id, action: 'validate' });
          toast.success(t('expenses.actions.validated', { title: expense.title }));
        }}
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={close}
        title={t('expenses.actions.cancelTitle', { title: expense.title })}
        description={
          privileged
            ? t('expenses.actions.cancelDescription')
            : t('expenses.actions.cancelDescriptionMine')
        }
        confirmLabel={t('expenses.actions.cancel')}
        tone="destructive"
        onConfirm={async () => {
          await transition.mutateAsync({ id: expense.id, action: 'cancel' });
          toast.success(t('expenses.actions.cancelled', { title: expense.title }));
        }}
      />
      <ConfirmDialog
        open={dialog === 'remove'}
        onOpenChange={close}
        title={t('expenses.actions.removeTitle', { title: expense.title })}
        description={t('expenses.actions.removeDescription')}
        confirmLabel={t('expenses.actions.remove')}
        tone="destructive"
        onConfirm={async () => {
          await remove.mutateAsync(expense.id);
          toast.success(t('expenses.actions.removed'));
          void navigate({ to: '/expenses' });
        }}
      />
      <PayDialog expense={expense} open={dialog === 'pay'} onOpenChange={close} />
    </div>
  );
}

function PayDialog({
  expense,
  open,
  onOpenChange,
}: {
  expense: ExpenseDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? <PayForm expense={expense} onOpenChange={onOpenChange} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PayForm({
  expense,
  onOpenChange,
}: {
  expense: ExpenseDetail;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const pay = usePayExpense();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const today = toCompanyIsoDate();
  const schema = z
    .object({ paid_at: z.string().min(1, t('forms.required')), method: z.enum(PAYMENT_METHODS) })
    .refine((values) => values.paid_at <= today, {
      path: ['paid_at'],
      message: t('expenses.pay.future'),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { paid_at: today, method: 'virement' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await pay.mutateAsync({ id: expense.id, key: keyFor(values), body: values });
      toast.success(t('expenses.pay.done', { title: expense.title }));
      onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('expenses.pay.title', { title: expense.title })}</DialogTitle>
        <DialogDescription>
          {expense.awaiting_validation
            ? t('expenses.pay.descriptionUnvalidated', { amount: formatMoney(expense.amount_ttc) })
            : t('expenses.pay.description', { amount: formatMoney(expense.amount_ttc) })}
        </DialogDescription>
      </DialogHeader>
      <Controller
        control={form.control}
        name="paid_at"
        render={({ field }) => (
          <Field label={t('expenses.pay.paidAt')} error={errors.paid_at?.message} required>
            {(control) => (
              <DateField {...control} max={today} value={field.value} onChange={field.onChange} />
            )}
          </Field>
        )}
      />
      <Controller
        control={form.control}
        name="method"
        render={({ field }) => (
          <Field label={t('expenses.pay.method')} error={errors.method?.message} required>
            {(control) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  const method = PAYMENT_METHODS.find((item) => item === value);
                  if (method) field.onChange(method);
                }}
              >
                <SelectTrigger {...control} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {PAYMENT_METHODS.map((method) => (
                    <SelectItem key={method} value={method}>
                      {t(`expenses.methods.${method}` as const)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />
      <FormError message={formError} />
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => onOpenChange(false)}
        >
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('expenses.pay.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- Contenu ---------- */

function ExpenseBody({ expense, currency }: { expense: ExpenseDetail; currency?: string }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, currency);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <ExpenseStatusBadge expense={expense} />
        {expense.is_recurring && expense.recurrence ? (
          <span className="inline-flex items-center gap-1 text-muted-foreground">
            <Repeat className="size-3.5" />
            {t('expenses.recurringEvery', {
              period: t(`expenses.recurrence.${expense.recurrence}` as const),
            })}
          </span>
        ) : null}
        {expense.parent_expense_id ? (
          <Link
            to="/expenses/$expenseId"
            params={{ expenseId: expense.parent_expense_id }}
            className="text-muted-foreground underline-offset-4 hover:text-foreground hover:underline"
          >
            {t('expenses.generatedFrom')}
          </Link>
        ) : null}
      </div>

      {expense.awaiting_validation && expense.status === 'pending' ? (
        <p className="rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
          {t('expenses.detail.awaitingHint')}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-3">
        <Amount label={t('expenses.fields.amountHt')} value={money(expense.amount_ht)} />
        <Amount label={t('expenses.fields.vat')} value={money(expense.vat_amount)} />
        <Amount label={t('expenses.fields.amountTtc')} value={money(expense.amount_ttc)} strong />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t('expenses.detail.information')}>
          <DetailList
            items={[
              { label: t('expenses.fields.supplier'), value: expense.supplier_name },
              { label: t('expenses.fields.date'), value: formatDate(expense.expense_date) },
              ...(expense.due_date
                ? [
                    {
                      label: t('expenses.fields.dueDate'),
                      value: (
                        <span className={cn(expense.is_overdue && 'font-medium text-danger')}>
                          {formatDate(expense.due_date)}
                        </span>
                      ),
                    },
                  ]
                : []),
              {
                label: t('expenses.fields.user'),
                value: expense.user?.name ?? t('expenses.company'),
              },
              { label: t('expenses.fields.category'), value: expense.category?.name ?? '—' },
              {
                label: t('expenses.fields.project'),
                value: expense.project ? (
                  <Link
                    to="/projects/$projectId"
                    params={{ projectId: expense.project.id }}
                    className="underline-offset-4 hover:underline"
                  >
                    {expense.project.title}
                  </Link>
                ) : (
                  '—'
                ),
              },
            ]}
          />
        </Section>
        <Section title={t('expenses.detail.history')}>
          <DetailList
            items={[
              { label: t('expenses.detail.createdAt'), value: formatDateTime(expense.created_at) },
              {
                label: t('expenses.detail.validatedAt'),
                value: expense.validated_at
                  ? formatDateTime(expense.validated_at)
                  : t('expenses.detail.notYet'),
              },
              {
                label: t('expenses.detail.paidAt'),
                value: expense.paid_at
                  ? `${formatDate(expense.paid_at)}${expense.payment_method ? ` · ${t(`expenses.methods.${expense.payment_method}` as const)}` : ''}`
                  : t('expenses.detail.notYet'),
              },
            ]}
          />
        </Section>
      </div>

      {expense.items.length > 0 ? (
        <Section title={t('expenses.detail.lines')}>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-xs text-muted-foreground">
                  <th scope="col" className="py-2 pr-3 font-medium">
                    {t('expenses.detail.lineDescription')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('expenses.detail.lineQuantity')}
                  </th>
                  <th scope="col" className="px-3 py-2 text-right font-medium">
                    {t('expenses.detail.lineUnitPrice')}
                  </th>
                  <th scope="col" className="py-2 pl-3 text-right font-medium">
                    {t('expenses.detail.lineTotal')}
                  </th>
                </tr>
              </thead>
              <tbody>
                {expense.items.map((item) => (
                  <tr key={item.id} className="border-b border-border last:border-0">
                    <td className="py-2 pr-3">{item.description}</td>
                    <td className="px-3 py-2 text-right tabular-nums">
                      {formatNumber(item.quantity)}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums whitespace-nowrap">
                      {money(item.unit_price)}
                    </td>
                    <td className="py-2 pl-3 text-right font-medium tabular-nums whitespace-nowrap">
                      {money(item.line_total)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Section>
      ) : null}

      <ReceiptSection expense={expense} />
    </div>
  );
}

function Amount({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className={cn('mt-1 text-lg tabular-nums', strong ? 'font-semibold' : 'font-medium')}>
        {value}
      </p>
    </div>
  );
}

/* ---------- Justificatif ---------- */

function ReceiptSection({ expense }: { expense: ExpenseDetail }) {
  const { t } = useTranslation();
  const privileged = useCan('POST /expenses/{id}/validate');
  const editable = availableExpenseActions(expense, privileged).receipt;
  const attach = useAttachReceipt();
  const detach = useDetachReceipt();
  const [preview, setPreview] = useState<StoredFile | null>(null);
  const [confirmDetach, setConfirmDetach] = useState(false);
  const receipt = expense.receipt;
  const isImage = receipt?.file_type.startsWith('image/') ?? false;
  const isPdf = receipt?.file_type === 'application/pdf';

  const onUploaded = (file: StoredFile) => {
    if (!file.id) return;
    attach.mutate(
      { id: expense.id, fileId: file.id },
      {
        onSuccess: () => toast.success(t('expenses.receipt.attachedToast')),
        onError: () => toast.error(t('expenses.receipt.attachFailed')),
      },
    );
  };

  return (
    <Section
      title={t('expenses.receipt.title')}
      description={editable ? t('expenses.receipt.hint') : undefined}
    >
      {receipt ? (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-md border border-border px-3 py-2.5">
          <span className="flex min-w-0 items-center gap-2 text-sm">
            <FileText className="size-4 shrink-0 text-muted-foreground" />
            <span className="truncate font-medium">{receipt.file_name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">
              {formatBytes(receipt.file_size)}
            </span>
          </span>
          <span className="flex gap-1">
            <Button
              variant="outline"
              size="sm"
              onClick={() =>
                setPreview({
                  id: receipt.id,
                  file_name: receipt.file_name,
                  file_type: receipt.file_type,
                  file_size: String(receipt.file_size),
                  category: isImage ? 'image' : isPdf ? 'pdf' : 'document',
                  purpose: 'receipt',
                })
              }
            >
              <Eye />
              {t('expenses.receipt.view')}
            </Button>
            {editable ? (
              <Button variant="ghost" size="sm" onClick={() => setConfirmDetach(true)}>
                <Unlink />
                {t('expenses.receipt.detach')}
              </Button>
            ) : null}
          </span>
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">{t('expenses.receipt.none')}</p>
      )}
      {editable ? (
        <div className="space-y-1">
          {receipt ? (
            <p className="text-xs text-muted-foreground">{t('expenses.receipt.replaceHint')}</p>
          ) : null}
          <FileUploader purpose="receipt" onUploaded={onUploaded} disabled={attach.isPending} />
        </div>
      ) : null}
      <FilePreviewDialog file={preview} onOpenChange={(open) => !open && setPreview(null)} />
      <ConfirmDialog
        open={confirmDetach}
        onOpenChange={setConfirmDetach}
        title={t('expenses.receipt.detachTitle', { name: receipt?.file_name ?? '' })}
        description={t('expenses.receipt.detachDescription')}
        confirmLabel={t('expenses.receipt.detach')}
        tone="destructive"
        onConfirm={async () => {
          await detach.mutateAsync(expense.id);
          toast.success(t('expenses.receipt.detached'));
        }}
      />
    </Section>
  );
}
