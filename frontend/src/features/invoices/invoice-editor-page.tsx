import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft } from 'lucide-react';
import {
  Controller,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, toNullable } from '@/components/forms/form-values';
import { Page } from '@/components/page';
import { ClientPicker, ProjectPicker } from '@/components/pickers/pickers';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { useCompanySettings } from '@/features/company';
import { getCompanyLocale } from '@/lib/company-locale';
import { toCompanyIsoDate } from '@/lib/format';
import { shiftDay } from '@/lib/zoned-date';
import { toCents } from '@/lib/money';
import {
  percentToBasisPoints,
  percentToRate,
  previewDocument,
  rateToPercent,
  toApiNumber,
  type DiscountKind,
} from './invoice-math';
import {
  invoiceKeys,
  useCreateInvoice,
  useInvoice,
  useUpdateInvoice,
  type InvoiceDetail,
  type InvoiceItemInput,
} from './invoices-api';
import {
  DISCOUNT_KINDS,
  emptyLine,
  LineItemsEditor,
  TotalsPreview,
  type LineFormValue,
  type WithLines,
} from './line-items-editor';

const newRoute = getRouteApi('/app/invoices/new');
const editRoute = getRouteApi('/app/invoices/$invoiceId/edit');

type EditableType = 'invoice' | 'quote' | 'credit_note';

/* ---------- Conversions formulaire ↔ API ---------- */

const amountText = (value: number | null | undefined) =>
  value === null || value === undefined ? '' : String(value);

function lineFromItem(item: InvoiceDetail['items'][number]): LineFormValue {
  return {
    description: item.description,
    quantity: String(item.quantity),
    unit: fromNullable(item.unit),
    unit_price: String(item.unit_price),
    vat_percent: rateToPercent(item.vat_rate),
    discount_type: item.discount_type ?? 'none',
    discount_value: item.discount_type ? amountText(item.discount_value) : '',
  };
}

/** Lignes du formulaire → lignes du DTO (taux en fraction, remise `none` → null). */
export function linesToApi(lines: readonly LineFormValue[]): InvoiceItemInput[] {
  return lines.map((line) => ({
    description: line.description.trim(),
    quantity: toApiNumber(line.quantity),
    unit: toNullable(line.unit),
    unit_price: toApiNumber(line.unit_price),
    vat_rate: percentToRate(line.vat_percent),
    discount_type: line.discount_type === 'none' ? null : line.discount_type,
    discount_value: line.discount_type === 'none' ? null : toApiNumber(line.discount_value),
  }));
}

/* ---------- Validation ---------- */

const isAmount = (value: string) => {
  const cents = toCents(value);
  return cents !== null && cents >= 0;
};
const isPercent = (value: string) => percentToBasisPoints(value || '0') !== null;

/** Schéma d'une ligne, partagé avec l'avoir partiel. */
export function lineSchema(t: TFunction) {
  return z
    .object({
      description: z
        .string()
        .trim()
        .min(1, t('forms.required'))
        .max(2000, t('forms.tooLong', { max: 2000 })),
      quantity: z.string().refine((value) => {
        const cents = toCents(value);
        return cents !== null && cents >= 1;
      }, t('invoices.validation.quantity')),
      unit: z.string().max(20, t('forms.tooLong', { max: 20 })),
      unit_price: z.string().refine(isAmount, t('invoices.validation.amount')),
      vat_percent: z.string().refine(isPercent, t('invoices.validation.percent')),
      discount_type: z.enum(DISCOUNT_KINDS),
      discount_value: z.string(),
    })
    .superRefine((line, ctx) => {
      if (line.discount_type === 'none') return;
      const valid =
        line.discount_type === 'percent'
          ? isPercent(line.discount_value) && line.discount_value.trim() !== ''
          : isAmount(line.discount_value);
      if (!valid) {
        ctx.addIssue({
          code: 'custom',
          path: ['discount_value'],
          message: t(
            line.discount_type === 'percent'
              ? 'invoices.validation.percent'
              : 'invoices.validation.amount',
          ),
        });
      }
    });
}

/** Le formulaire est typé par son schéma ; l'éditeur de lignes n'en voit que `items`. */
export function linesForm<T extends WithLines>(form: {
  control: Control<T>;
  register: UseFormRegister<T>;
  formState: { errors: FieldErrors<T> };
}) {
  return {
    control: form.control as unknown as Control<WithLines>,
    register: form.register as unknown as UseFormRegister<WithLines>,
    errors: form.formState.errors as unknown as FieldErrors<WithLines>,
  };
}

/* ---------- Pages ---------- */

/** Nouveau devis ou nouvelle facture (brouillon). */
export function InvoiceCreatePage() {
  const { t } = useTranslation();
  const search = newRoute.useSearch();
  const settings = useCompanySettings();

  if (settings.isPending) {
    return (
      <Page title={t('invoices.editor.createTitle_invoice')}>
        <LoadingState />
      </Page>
    );
  }
  const type = search.type ?? 'invoice';
  const currency = settings.data?.default_currency ?? getCompanyLocale().currency;
  const vatPercent = rateToPercent(settings.data?.default_vat_rate ?? 0.2);
  return (
    <InvoiceEditor
      key={type}
      mode="create"
      type={type}
      defaults={{
        clientId: search.client_id ?? '',
        projectId: search.project_id ?? '',
        currency,
        vatPercent,
      }}
    />
  );
}

/** Modification : tout pour un brouillon ; échéance, validité, projet et textes une fois émis. */
export function InvoiceEditPage() {
  const { t } = useTranslation();
  const { invoiceId } = editRoute.useParams();
  const invoice = useInvoice(invoiceId);

  if (invoice.isPending) {
    return (
      <Page title={t('invoices.editor.editTitle')}>
        <LoadingState />
      </Page>
    );
  }
  if (invoice.isError) {
    return (
      <Page title={t('invoices.editor.editTitle')}>
        <ErrorState error={invoice.error} onRetry={() => void invoice.refetch()} />
      </Page>
    );
  }
  return (
    <InvoiceEditor
      key={`${invoice.data.id}-${invoice.data.version}`}
      mode="edit"
      type={invoice.data.type}
      source={invoice.data}
      defaults={{
        clientId: invoice.data.client_id,
        projectId: invoice.data.project_id ?? '',
        currency: invoice.data.currency,
        vatPercent: rateToPercent(invoice.data.vat_rate),
      }}
    />
  );
}

/* ---------- Éditeur ---------- */

interface EditorDefaults {
  clientId: string;
  projectId: string;
  currency: string;
  vatPercent: string;
}

function InvoiceEditor({
  mode,
  type,
  source,
  defaults,
}: {
  mode: 'create' | 'edit';
  type: EditableType;
  source?: InvoiceDetail;
  defaults: EditorDefaults;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useCreateInvoice();
  const update = useUpdateInvoice();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  /** Un document émis est verrouillé : seuls l'échéance, la validité, le projet et les textes changent. */
  const locked = source !== undefined && source.status !== 'draft';
  const isQuote = type === 'quote';
  const isCreditNote = type === 'credit_note';

  const schema = useMemo(
    () =>
      z
        .object({
          client_id: z.string().min(1, t('forms.required')),
          project_id: z.string(),
          issue_date: z.string().min(1, t('forms.required')),
          due_date: z.string(),
          valid_until: z.string(),
          currency: z
            .string()
            .trim()
            .regex(/^[A-Za-z]{3}$/, t('invoices.validation.currency')),
          vat_percent: z.string().refine(isPercent, t('invoices.validation.percent')),
          discount_type: z.enum(DISCOUNT_KINDS),
          discount_value: z.string(),
          notes: z.string().max(5000, t('forms.tooLong', { max: 5000 })),
          payment_terms: z.string().max(2000, t('forms.tooLong', { max: 2000 })),
          footer: z.string().max(2000, t('forms.tooLong', { max: 2000 })),
          items: z.array(lineSchema(t)),
        })
        .superRefine((values, ctx) => {
          if (values.discount_type !== 'none') {
            const valid =
              values.discount_type === 'percent'
                ? values.discount_value.trim() !== '' && isPercent(values.discount_value)
                : isAmount(values.discount_value);
            if (!valid) {
              ctx.addIssue({
                code: 'custom',
                path: ['discount_value'],
                message: t(
                  values.discount_type === 'percent'
                    ? 'invoices.validation.percent'
                    : 'invoices.validation.amount',
                ),
              });
            }
          }
          if (values.due_date && values.issue_date && values.due_date < values.issue_date) {
            ctx.addIssue({
              code: 'custom',
              path: ['due_date'],
              message: t('invoices.validation.dueBeforeIssue'),
            });
          }
          if (values.valid_until && values.issue_date && values.valid_until < values.issue_date) {
            ctx.addIssue({
              code: 'custom',
              path: ['valid_until'],
              message: t('invoices.validation.validBeforeIssue'),
            });
          }
        }),
    [t],
  );
  type Values = z.infer<typeof schema>;

  const today = toCompanyIsoDate();
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: source
      ? {
          client_id: source.client_id,
          project_id: source.project_id ?? '',
          issue_date: source.issue_date,
          due_date: source.due_date ?? '',
          valid_until: source.valid_until ?? '',
          currency: source.currency,
          vat_percent: rateToPercent(source.vat_rate),
          discount_type: source.discount_type ?? 'none',
          discount_value: source.discount_type ? amountText(source.discount_value) : '',
          notes: fromNullable(source.notes),
          payment_terms: fromNullable(source.payment_terms),
          footer: fromNullable(source.footer),
          items: source.items.map(lineFromItem),
        }
      : {
          client_id: defaults.clientId,
          project_id: defaults.projectId,
          issue_date: today,
          due_date: isQuote ? '' : shiftDay(today, 30),
          valid_until: isQuote ? shiftDay(today, 30) : '',
          currency: defaults.currency,
          vat_percent: defaults.vatPercent,
          discount_type: 'none',
          discount_value: '',
          notes: '',
          payment_terms: '',
          footer: '',
          items: [emptyLine(defaults.vatPercent)],
        },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const [items, discountType, discountValue, currencyInput, vatPercent] = useWatch({
    control: form.control,
    name: ['items', 'discount_type', 'discount_value', 'currency', 'vat_percent'],
  });
  const currency = /^[A-Za-z]{3}$/.test(currencyInput.trim())
    ? currencyInput.trim().toUpperCase()
    : defaults.currency;
  const preview = useMemo(
    () => previewDocument(items, { type: discountType, value: discountValue }),
    [items, discountType, discountValue],
  );

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setConflict(false);
    if (!locked && preview.globalDiscountTooHigh) {
      form.setError('discount_value', {
        type: 'manual',
        message: t('invoices.totalsBox.discountTooHigh'),
      });
      return;
    }
    const texts = {
      notes: toNullable(values.notes),
      payment_terms: toNullable(values.payment_terms),
      footer: toNullable(values.footer),
      project_id: values.project_id || null,
    };
    const dates = isQuote
      ? { valid_until: values.valid_until || null }
      : isCreditNote
        ? {}
        : { due_date: values.due_date || null };
    const full = {
      ...texts,
      ...dates,
      client_id: values.client_id,
      issue_date: values.issue_date,
      currency: values.currency.trim().toUpperCase(),
      vat_rate: percentToRate(values.vat_percent),
      discount_type: values.discount_type === 'none' ? null : values.discount_type,
      discount_value: values.discount_type === 'none' ? null : toApiNumber(values.discount_value),
      items: linesToApi(values.items),
    };
    try {
      if (source) {
        const saved = await update.mutateAsync({
          id: source.id,
          body: locked
            ? { ...texts, ...dates, version: source.version }
            : { ...full, version: source.version },
        });
        toast.success(t('invoices.editor.saved'));
        void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: saved.id } });
      } else {
        const created = await create.mutateAsync({ ...full, type: isQuote ? 'quote' : 'invoice' });
        toast.success(
          t(isQuote ? 'invoices.editor.createdQuote' : 'invoices.editor.createdInvoice'),
        );
        void navigate({ to: '/invoices/$invoiceId', params: { invoiceId: created.id } });
      }
    } catch (error) {
      if (isApiError(error) && error.is('VERSION_CONFLICT')) {
        setConflict(true);
        return;
      }
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  const reload = () => {
    if (!source) return;
    void queryClient.invalidateQueries({ queryKey: invoiceKeys.detail(source.id) });
  };

  const backLink = source
    ? ({ to: '/invoices/$invoiceId', params: { invoiceId: source.id } } as const)
    : ({ to: '/invoices', search: { tab: isQuote ? 'quote' : 'invoice' } } as const);

  const title = source
    ? t('invoices.editor.editTitleNamed', {
        name: source.invoice_number ?? t('invoices.draftNumber'),
      })
    : t(isQuote ? 'invoices.editor.createTitle_quote' : 'invoices.editor.createTitle_invoice');

  const lines = linesForm(form);

  return (
    <Page
      title={title}
      description={t(`invoices.types.${type}` as const)}
      actions={
        <Button asChild variant="ghost">
          <Link {...backLink}>
            <ArrowLeft />
            {t('invoices.editor.back')}
          </Link>
        </Button>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {conflict ? (
          <div
            role="alert"
            className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            <p>{t('invoices.editor.conflict')}</p>
            <Button type="button" size="sm" variant="outline" onClick={reload}>
              {t('invoices.editor.reload')}
            </Button>
          </div>
        ) : null}
        {locked ? (
          <p className="rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
            {t('invoices.editor.lockedHint')}
          </p>
        ) : null}

        <Section title={t('invoices.editor.general')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Controller
              control={form.control}
              name="client_id"
              render={({ field }) => (
                <Field
                  label={t('invoices.fields.client')}
                  error={errors.client_id?.message}
                  required
                >
                  {(control) => (
                    <ClientPicker
                      {...control}
                      disabled={locked || isCreditNote}
                      value={field.value || null}
                      onChange={(id) => field.onChange(id ?? '')}
                    />
                  )}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="project_id"
              render={({ field }) => (
                <Field label={t('invoices.fields.project')} error={errors.project_id?.message}>
                  {(control) => (
                    <ProjectPicker
                      {...control}
                      clearable
                      placeholder={t('invoices.editor.noProject')}
                      value={field.value || null}
                      onChange={(id) => field.onChange(id ?? '')}
                    />
                  )}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="issue_date"
              render={({ field }) => (
                <Field
                  label={t('invoices.fields.issueDate')}
                  error={errors.issue_date?.message}
                  description={locked ? undefined : t('invoices.editor.issueDateHint')}
                  required
                >
                  {(control) => (
                    <DateField
                      {...control}
                      disabled={locked}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                </Field>
              )}
            />
            {isCreditNote ? null : isQuote ? (
              <Controller
                control={form.control}
                name="valid_until"
                render={({ field }) => (
                  <Field
                    label={t('invoices.fields.validUntil')}
                    error={errors.valid_until?.message}
                  >
                    {(control) => (
                      <DateField {...control} value={field.value} onChange={field.onChange} />
                    )}
                  </Field>
                )}
              />
            ) : (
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
            )}
            <Field
              label={t('invoices.fields.currency')}
              error={errors.currency?.message}
              description={t('invoices.editor.currencyHint')}
            >
              {(control) => (
                <Input
                  {...control}
                  disabled={locked}
                  maxLength={3}
                  autoComplete="off"
                  className="uppercase"
                  {...form.register('currency')}
                />
              )}
            </Field>
            <Field
              label={t('invoices.fields.defaultVat')}
              error={errors.vat_percent?.message}
              description={t('invoices.editor.defaultVatHint')}
            >
              {(control) => (
                <Input
                  {...control}
                  disabled={locked}
                  inputMode="decimal"
                  className="text-right tabular-nums"
                  {...form.register('vat_percent')}
                />
              )}
            </Field>
          </div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Section
            title={t('invoices.editor.lines')}
            description={locked ? t('invoices.editor.linesLocked') : t('invoices.editor.linesHint')}
          >
            <fieldset disabled={locked} className="min-w-0 space-y-3">
              <legend className="sr-only">{t('invoices.editor.lines')}</legend>
              <LineItemsEditor
                control={lines.control}
                register={lines.register}
                errors={lines.errors}
                currency={currency}
                preview={preview}
                defaultVatPercent={vatPercent}
              />
            </fieldset>
          </Section>

          <div className="space-y-6">
            <Section title={t('invoices.editor.globalDiscount')}>
              <Controller
                control={form.control}
                name="discount_type"
                render={({ field }) => (
                  <Field
                    label={t('invoices.editor.discountType')}
                    error={errors.discount_value?.message}
                  >
                    {(control) => (
                      <div className="flex gap-1.5">
                        <Select
                          disabled={locked}
                          value={field.value}
                          onValueChange={(value) =>
                            field.onChange(
                              DISCOUNT_KINDS.find((item): item is DiscountKind => item === value) ??
                                'none',
                            )
                          }
                        >
                          <SelectTrigger {...control} className="w-28 shrink-0">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {DISCOUNT_KINDS.map((item) => (
                              <SelectItem key={item} value={item}>
                                {t(`invoices.discount.${item}` as const, { currency })}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                        {field.value === 'none' ? null : (
                          <Input
                            disabled={locked}
                            inputMode="decimal"
                            aria-label={t('invoices.editor.discountValue')}
                            className="text-right tabular-nums"
                            {...form.register('discount_value')}
                          />
                        )}
                      </div>
                    )}
                  </Field>
                )}
              />
            </Section>
            <Section title={t('invoices.editor.totals')}>
              <TotalsPreview preview={preview} currency={currency} />
            </Section>
          </div>
        </div>

        <Section title={t('invoices.editor.texts')}>
          <div className="grid gap-4">
            <Field label={t('invoices.fields.notes')} error={errors.notes?.message}>
              {(control) => <Textarea {...control} rows={3} {...form.register('notes')} />}
            </Field>
            {isCreditNote ? null : (
              <Field
                label={t('invoices.fields.paymentTerms')}
                error={errors.payment_terms?.message}
              >
                {(control) => (
                  <Textarea {...control} rows={2} {...form.register('payment_terms')} />
                )}
              </Field>
            )}
            <Field
              label={t('invoices.fields.footer')}
              error={errors.footer?.message}
              description={t('invoices.editor.footerHint')}
            >
              {(control) => <Textarea {...control} rows={2} {...form.register('footer')} />}
            </Field>
          </div>
        </Section>

        <FormError message={formError} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link {...backLink}>{t('actions.cancel')}</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting || (mode === 'edit' && !isDirty)}>
            {isSubmitting
              ? t('actions.working')
              : mode === 'edit'
                ? t('invoices.editor.save')
                : t('invoices.editor.saveDraft')}
          </Button>
        </div>
      </form>
    </Page>
  );
}
