import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Download } from 'lucide-react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { toNullable } from '@/components/forms/form-values';
import { MoneyField } from '@/components/forms/money-field';
import { ClientPicker } from '@/components/pickers/pickers';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney, toCompanyIsoDate } from '@/lib/format';
import { toCents } from '@/lib/money';
import { shiftDay } from '@/lib/zoned-date';
import { cn } from '@/lib/utils';
import { lineSchema, linesForm, linesToApi } from './invoice-editor-page';
import { previewDocument, rateToPercent } from './invoice-math';
import {
  fetchInvoicePdf,
  invoiceKeys,
  PAYMENT_METHODS,
  useConvertQuote,
  useCreateCreditNote,
  useDuplicateInvoice,
  useMarkPaid,
  useRecordPayment,
  useSendInvoice,
  type InvoiceDetail,
  type PaymentMethod,
} from './invoices-api';
import { LineItemsEditor, TotalsPreview, type LineFormValue } from './line-items-editor';
import { useIntentKey } from '@/lib/use-intent-key';

interface DialogProps {
  doc: InvoiceDetail;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

/** Nom du document dans les titres (R34) : numéro, ou « Brouillon ». */
function useDocName(doc: InvoiceDetail) {
  const { t } = useTranslation();
  return doc.invoice_number ?? t('invoices.draftNumber');
}

function FormDialog({
  open,
  onOpenChange,
  className,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('max-h-[90vh] overflow-y-auto sm:max-w-lg', className)}>
        {/* Le contenu est démonté à la fermeture : chaque ouverture repart d'une saisie et d'une clé neuves. */}
        {open ? children : null}
      </DialogContent>
    </Dialog>
  );
}

function Footer({
  pending,
  label,
  onCancel,
}: {
  pending: boolean;
  label: string;
  onCancel: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DialogFooter>
      <Button type="button" variant="outline" disabled={pending} onClick={onCancel}>
        {t('actions.cancel')}
      </Button>
      <Button type="submit" disabled={pending}>
        {pending ? t('actions.working') : label}
      </Button>
    </DialogFooter>
  );
}

/* ---------- Envoi par e-mail ---------- */

export function SendInvoiceDialog(props: DialogProps) {
  return (
    <FormDialog open={props.open} onOpenChange={props.onOpenChange}>
      <SendForm {...props} />
    </FormDialog>
  );
}

function SendForm({ doc, onOpenChange }: DialogProps) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const send = useSendInvoice();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = z.object({
    to: z.union([z.literal(''), z.email(t('forms.invalidEmail'))]),
    subject: z.string().max(200, t('forms.tooLong', { max: 200 })),
    message: z.string().max(5000, t('forms.tooLong', { max: 5000 })),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { to: doc.client_details.email ?? '', subject: '', message: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      ...(values.to.trim() ? { to: values.to.trim() } : {}),
      subject: toNullable(values.subject),
      message: toNullable(values.message),
    };
    try {
      const result = await send.mutateAsync({ id: doc.id, key: keyFor(body), body });
      toast.success(t('invoices.send.sent', { to: result.email.sent_to }), {
        description: result.email.issued_now
          ? t('invoices.send.issuedNow', { number: result.invoice_number ?? '' })
          : undefined,
      });
      onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('invoices.send.title', { name })}</DialogTitle>
        <DialogDescription>
          {doc.status === 'draft'
            ? t('invoices.send.draftWarning')
            : t('invoices.send.description')}
        </DialogDescription>
      </DialogHeader>
      <Field
        label={t('invoices.send.to')}
        error={errors.to?.message}
        description={t('invoices.send.toHint')}
      >
        {(control) => (
          <Input {...control} type="email" autoComplete="off" {...form.register('to')} />
        )}
      </Field>
      <Field label={t('invoices.send.subject')} error={errors.subject?.message}>
        {(control) => (
          <Input
            {...control}
            placeholder={t('invoices.send.subjectPlaceholder')}
            {...form.register('subject')}
          />
        )}
      </Field>
      <Field label={t('invoices.send.message')} error={errors.message?.message}>
        {(control) => <Textarea {...control} rows={5} {...form.register('message')} />}
      </Field>
      <FormError message={formError} />
      <Footer
        pending={isSubmitting}
        label={doc.status === 'draft' ? t('invoices.send.issueAndSend') : t('invoices.send.submit')}
        onCancel={() => onOpenChange(false)}
      />
    </form>
  );
}

/* ---------- Paiement (partiel) et solde ---------- */

export function PaymentDialog(props: DialogProps & { mode: 'partial' | 'full' }) {
  return (
    <FormDialog open={props.open} onOpenChange={props.onOpenChange}>
      <PaymentForm {...props} />
    </FormDialog>
  );
}

function PaymentForm({ doc, onOpenChange, mode }: DialogProps & { mode: 'partial' | 'full' }) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const record = useRecordPayment();
  const markPaid = useMarkPaid();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const balanceCents = Math.round(doc.balance_due * 100);
  const balance = formatMoney(doc.balance_due, doc.currency);
  const today = toCompanyIsoDate();
  /** Un solde à centimes (TVA en Ariary) doit pouvoir être payé au centime près, sinon la facture ne se solde jamais. */
  const amountDecimals = Number.isInteger(doc.balance_due) ? undefined : 2;

  const schema = z
    .object({
      amount: z.string(),
      paid_at: z.string().min(1, t('forms.required')),
      method: z.enum(PAYMENT_METHODS),
      reference: z.string().max(100, t('forms.tooLong', { max: 100 })),
      notes: z.string().max(2000, t('forms.tooLong', { max: 2000 })),
    })
    .superRefine((values, ctx) => {
      if (values.paid_at > today) {
        ctx.addIssue({ code: 'custom', path: ['paid_at'], message: t('invoices.payment.future') });
      }
      if (values.paid_at && values.paid_at < doc.issue_date) {
        ctx.addIssue({
          code: 'custom',
          path: ['paid_at'],
          message: t('invoices.payment.beforeIssue'),
        });
      }
      if (mode === 'full') return;
      const cents = toCents(values.amount);
      if (cents === null || cents <= 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: t('invoices.validation.positive'),
        });
      } else if (cents > balanceCents) {
        ctx.addIssue({
          code: 'custom',
          path: ['amount'],
          message: t('invoices.payment.exceeds', { balance }),
        });
      }
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      amount: String(doc.balance_due),
      paid_at: today,
      method: doc.payment_method ?? 'virement',
      reference: '',
      notes: '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const common = {
      paid_at: values.paid_at,
      method: values.method,
      reference: toNullable(values.reference),
      notes: toNullable(values.notes),
    };
    try {
      if (mode === 'full') {
        await markPaid.mutateAsync({ id: doc.id, key: keyFor(common), body: common });
        toast.success(t('invoices.payment.markedPaid', { name }));
      } else {
        const cents = toCents(values.amount) ?? 0;
        const body = { ...common, amount: cents / 100 };
        const result = await record.mutateAsync({ id: doc.id, key: keyFor(body), body });
        toast.success(
          result.invoice.balance_due === 0
            ? t('invoices.payment.recordedPaid', { name })
            : t('invoices.payment.recorded', {
                name,
                balance: formatMoney(result.invoice.balance_due, doc.currency),
              }),
        );
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {mode === 'full'
            ? t('invoices.payment.fullTitle', { name })
            : t('invoices.payment.title', { name })}
        </DialogTitle>
        <DialogDescription>
          {mode === 'full'
            ? t('invoices.payment.fullDescription', { balance })
            : t('invoices.payment.description', { balance })}
        </DialogDescription>
      </DialogHeader>
      {mode === 'partial' ? (
        <Controller
          control={form.control}
          name="amount"
          render={({ field }) => (
            <Field label={t('invoices.payment.amount')} error={errors.amount?.message} required>
              {(control) => (
                <MoneyField
                  {...control}
                  currency={doc.currency}
                  decimals={amountDecimals}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            </Field>
          )}
        />
      ) : null}
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="paid_at"
          render={({ field }) => (
            <Field label={t('invoices.payment.paidAt')} error={errors.paid_at?.message} required>
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="method"
          render={({ field }) => (
            <Field label={t('invoices.payment.method')} error={errors.method?.message} required>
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
                    {PAYMENT_METHODS.map((method: PaymentMethod) => (
                      <SelectItem key={method} value={method}>
                        {t(`invoices.methods.${method}` as const)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
        />
      </div>
      <Field label={t('invoices.payment.reference')} error={errors.reference?.message}>
        {(control) => <Input {...control} autoComplete="off" {...form.register('reference')} />}
      </Field>
      <Field label={t('invoices.payment.notes')} error={errors.notes?.message}>
        {(control) => <Textarea {...control} rows={2} {...form.register('notes')} />}
      </Field>
      <FormError message={formError} />
      <Footer
        pending={isSubmitting}
        label={mode === 'full' ? t('invoices.payment.markPaid') : t('invoices.payment.submit')}
        onCancel={() => onOpenChange(false)}
      />
    </form>
  );
}

/* ---------- Avoir ---------- */

export function CreditNoteDialog(props: DialogProps) {
  return (
    <FormDialog open={props.open} onOpenChange={props.onOpenChange} className="sm:max-w-3xl">
      <CreditNoteForm {...props} />
    </FormDialog>
  );
}

function CreditNoteForm({ doc, onOpenChange }: DialogProps) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const navigate = useNavigate();
  const create = useCreateCreditNote();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const creditable = formatMoney(doc.total_ttc - doc.credited_total, doc.currency);

  const schema = z
    .object({
      scope: z.enum(['full', 'custom']),
      issue_date: z.string().min(1, t('forms.required')),
      notes: z.string().max(5000, t('forms.tooLong', { max: 5000 })),
      items: z.array(lineSchema(t)),
    })
    .superRefine((values, ctx) => {
      if (values.scope === 'custom' && values.items.length === 0) {
        ctx.addIssue({
          code: 'custom',
          path: ['items'],
          message: t('invoices.creditNote.noLines'),
        });
      }
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      scope: doc.credited_total > 0 ? 'custom' : 'full',
      issue_date: toCompanyIsoDate(),
      notes: '',
      items: doc.items.map((item): LineFormValue => ({
        description: item.description,
        quantity: String(item.quantity),
        unit: item.unit ?? '',
        unit_price: String(item.unit_price),
        vat_percent: rateToPercent(item.vat_rate),
        discount_type: item.discount_type ?? 'none',
        discount_value: item.discount_type ? String(item.discount_value) : '',
      })),
    },
  });
  const { errors, isSubmitting } = form.formState;
  const [scope, items] = useWatch({ control: form.control, name: ['scope', 'items'] });
  const preview = useMemo(() => previewDocument(items, { type: 'none', value: '' }), [items]);
  const lines = linesForm(form);

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      issue_date: values.issue_date,
      notes: toNullable(values.notes),
      ...(values.scope === 'custom' ? { items: linesToApi(values.items) } : {}),
    };
    try {
      const created = await create.mutateAsync({ id: doc.id, key: keyFor(body), body });
      toast.success(t('invoices.creditNote.created', { name }), {
        description: t('invoices.creditNote.createdHint'),
      });
      onOpenChange(false);
      void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: created.id } });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('invoices.creditNote.title', { name })}</DialogTitle>
        <DialogDescription>
          {t('invoices.creditNote.description', { amount: creditable })}
        </DialogDescription>
      </DialogHeader>
      <Controller
        control={form.control}
        name="scope"
        render={({ field }) => (
          <fieldset className="space-y-2">
            <legend className="text-sm font-medium">{t('invoices.creditNote.scope')}</legend>
            {(['full', 'custom'] as const).map((value) => (
              <label
                key={value}
                className="flex items-start gap-2 text-sm"
                aria-label={t(`invoices.creditNote.scope_${value}` as const)}
              >
                <input
                  type="radio"
                  name={field.name}
                  value={value}
                  checked={field.value === value}
                  onChange={() => field.onChange(value)}
                  className="mt-0.5 accent-primary"
                />
                <span>
                  <span className="font-medium">
                    {t(`invoices.creditNote.scope_${value}` as const)}
                  </span>
                  <span className="block text-xs text-muted-foreground">
                    {t(`invoices.creditNote.scope_${value}Hint` as const)}
                  </span>
                </span>
              </label>
            ))}
          </fieldset>
        )}
      />
      <Controller
        control={form.control}
        name="issue_date"
        render={({ field }) => (
          <Field label={t('invoices.fields.issueDate')} error={errors.issue_date?.message} required>
            {(control) => <DateField {...control} value={field.value} onChange={field.onChange} />}
          </Field>
        )}
      />
      {scope === 'custom' ? (
        <div className="space-y-3">
          <LineItemsEditor
            control={lines.control}
            register={lines.register}
            errors={lines.errors}
            currency={doc.currency}
            preview={preview}
            defaultVatPercent={rateToPercent(doc.vat_rate)}
          />
          <div className="rounded-md border border-border p-3">
            <TotalsPreview preview={preview} currency={doc.currency} />
          </div>
        </div>
      ) : null}
      <Field label={t('invoices.fields.notes')} error={errors.notes?.message}>
        {(control) => (
          <Textarea
            {...control}
            rows={2}
            placeholder={t('invoices.creditNote.notesPlaceholder')}
            {...form.register('notes')}
          />
        )}
      </Field>
      <FormError message={formError} />
      <Footer
        pending={isSubmitting}
        label={t('invoices.creditNote.submit')}
        onCancel={() => onOpenChange(false)}
      />
    </form>
  );
}

/* ---------- Conversion d'un devis ---------- */

export function ConvertQuoteDialog(props: DialogProps) {
  return (
    <FormDialog open={props.open} onOpenChange={props.onOpenChange}>
      <ConvertForm {...props} />
    </FormDialog>
  );
}

function ConvertForm({ doc, onOpenChange }: DialogProps) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const navigate = useNavigate();
  const convert = useConvertQuote();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const today = toCompanyIsoDate();
  const schema = z
    .object({ issue_date: z.string().min(1, t('forms.required')), due_date: z.string() })
    .refine((values) => !values.due_date || values.due_date >= values.issue_date, {
      path: ['due_date'],
      message: t('invoices.validation.dueBeforeIssue'),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { issue_date: today, due_date: shiftDay(today, 30) },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = { issue_date: values.issue_date, due_date: values.due_date || null };
    try {
      const invoice = await convert.mutateAsync({ id: doc.id, key: keyFor(body), body });
      if (invoice.already_converted) toast.info(t('invoices.convert.already', { name }));
      else toast.success(t('invoices.convert.done', { name }));
      onOpenChange(false);
      void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: invoice.id } });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('invoices.convert.title', { name })}</DialogTitle>
        <DialogDescription>{t('invoices.convert.description')}</DialogDescription>
      </DialogHeader>
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="issue_date"
          render={({ field }) => (
            <Field
              label={t('invoices.fields.issueDate')}
              error={errors.issue_date?.message}
              required
            >
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="due_date"
          render={({ field }) => (
            <Field label={t('invoices.fields.dueDate')} error={errors.due_date?.message}>
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
      </div>
      <FormError message={formError} />
      <Footer
        pending={isSubmitting}
        label={t('invoices.convert.submit')}
        onCancel={() => onOpenChange(false)}
      />
    </form>
  );
}

/* ---------- Duplication ---------- */

export function DuplicateDialog(props: DialogProps) {
  return (
    <FormDialog open={props.open} onOpenChange={props.onOpenChange}>
      <DuplicateForm {...props} />
    </FormDialog>
  );
}

function DuplicateForm({ doc, onOpenChange }: DialogProps) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const navigate = useNavigate();
  const duplicate = useDuplicateInvoice();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const isQuote = doc.type === 'quote';
  const today = toCompanyIsoDate();
  const schema = z.object({
    client_id: z.string().min(1, t('forms.required')),
    issue_date: z.string().min(1, t('forms.required')),
    limit_date: z.string(),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { client_id: doc.client_id, issue_date: today, limit_date: shiftDay(today, 30) },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      client_id: values.client_id,
      issue_date: values.issue_date,
      ...(isQuote
        ? { valid_until: values.limit_date || null }
        : { due_date: values.limit_date || null }),
    };
    try {
      const copy = await duplicate.mutateAsync({ id: doc.id, key: keyFor(body), body });
      toast.success(t('invoices.duplicate.done', { name }));
      onOpenChange(false);
      void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: copy.id } });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('invoices.duplicate.title', { name })}</DialogTitle>
        <DialogDescription>{t('invoices.duplicate.description')}</DialogDescription>
      </DialogHeader>
      <Controller
        control={form.control}
        name="client_id"
        render={({ field }) => (
          <Field label={t('invoices.fields.client')} error={errors.client_id?.message} required>
            {(control) => (
              <ClientPicker
                {...control}
                value={field.value || null}
                onChange={(id) => field.onChange(id ?? '')}
              />
            )}
          </Field>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="issue_date"
          render={({ field }) => (
            <Field
              label={t('invoices.fields.issueDate')}
              error={errors.issue_date?.message}
              required
            >
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="limit_date"
          render={({ field }) => (
            <Field
              label={isQuote ? t('invoices.fields.validUntil') : t('invoices.fields.dueDate')}
              error={errors.limit_date?.message}
            >
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
      </div>
      <FormError message={formError} />
      <Footer
        pending={isSubmitting}
        label={t('invoices.duplicate.submit')}
        onCancel={() => onOpenChange(false)}
      />
    </form>
  );
}

/* ---------- PDF ---------- */

/** Le PDF exige l'en-tête Authorization : il est téléchargé puis affiché depuis une URL locale. */
export function PdfDialog(props: DialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="flex h-[90vh] flex-col sm:max-w-4xl">
        {props.open ? <PdfViewer doc={props.doc} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PdfViewer({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const name = useDocName(doc);
  const pdf = useQuery({
    queryKey: [...invoiceKeys.detail(doc.id), 'pdf', doc.version, doc.status],
    queryFn: () => fetchInvoicePdf(doc.id),
    gcTime: 0,
    staleTime: 0,
  });
  const url = useMemo(() => (pdf.data ? URL.createObjectURL(pdf.data) : null), [pdf.data]);
  useEffect(() => {
    if (!url) return undefined;
    return () => URL.revokeObjectURL(url);
  }, [url]);
  const fileName = `${doc.invoice_number ?? t('invoices.pdf.draftFile')}.pdf`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{t('invoices.pdf.title', { name })}</DialogTitle>
        <DialogDescription>
          {doc.status === 'draft' ? t('invoices.pdf.draftHint') : t('invoices.pdf.description')}
        </DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
        {pdf.isPending ? (
          <LoadingState className="p-4" />
        ) : pdf.isError ? (
          <ErrorState error={pdf.error} onRetry={() => void pdf.refetch()} className="p-4" />
        ) : url ? (
          <iframe title={t('invoices.pdf.title', { name })} src={url} className="h-full w-full" />
        ) : null}
      </div>
      <DialogFooter>
        {url ? (
          <Button asChild>
            <a href={url} download={fileName}>
              <Download />
              {t('invoices.pdf.download')}
            </a>
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
