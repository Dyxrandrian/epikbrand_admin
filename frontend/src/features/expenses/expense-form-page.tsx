import { useMemo, useRef, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import { ArrowLeft, Paperclip, Plus, Trash2, X } from 'lucide-react';
import { Controller, useFieldArray, useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { MoneyField } from '@/components/forms/money-field';
import { Page } from '@/components/page';
import { ProjectPicker, UserPicker } from '@/components/pickers/pickers';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useCan } from '@/features/auth';
import { useCompanySettings } from '@/features/company';
import { checkUpload, uploadErrorMessage, uploadFile } from '@/features/files';
import { formatBytes, formatMoney, toCompanyIsoDate } from '@/lib/format';
import { toCents } from '@/lib/money';
import { useIntentKey } from '@/lib/use-intent-key';
import { cn } from '@/lib/utils';
import {
  isAmount,
  isPercent,
  percentToRate,
  previewExpense,
  toApiAmount,
  VAT_MODES,
  type VatMode,
} from './expense-math';
import {
  expenseKeys,
  RECURRENCES,
  useAttachReceipt,
  useCreateExpense,
  useExpense,
  useExpenseCategories,
  useUpdateExpense,
  type CreateExpenseInput,
  type ExpenseDetail,
  type Recurrence,
  type UpdateExpenseInput,
} from './expenses-api';

const newRoute = getRouteApi('/app/expenses/new');
const editRoute = getRouteApi('/app/expenses/$expenseId/edit');

const NO_CATEGORY = '__none__';
type RecurrenceChoice = 'none' | Recurrence;
const RECURRENCE_CHOICES: readonly RecurrenceChoice[] = ['none', ...RECURRENCES];

/* ---------- Pages ---------- */

export function ExpenseCreatePage() {
  const { t } = useTranslation();
  const search = newRoute.useSearch();
  const settings = useCompanySettings();
  if (settings.isPending) {
    return (
      <Page title={t('expenses.form.createTitle')}>
        <LoadingState />
      </Page>
    );
  }
  const rate = settings.data?.default_vat_rate;
  return (
    <ExpenseForm
      projectId={search.project_id ?? ''}
      defaultVatPercent={
        rate === null || rate === undefined ? '' : String(Math.round(rate * 10_000) / 100)
      }
      currency={settings.data?.default_currency ?? undefined}
    />
  );
}

export function ExpenseEditPage() {
  const { t } = useTranslation();
  const { expenseId } = editRoute.useParams();
  const expense = useExpense(expenseId);
  const settings = useCompanySettings();
  if (expense.isPending) {
    return (
      <Page title={t('expenses.form.editTitle')}>
        <LoadingState />
      </Page>
    );
  }
  if (expense.isError) {
    return (
      <Page title={t('expenses.form.editTitle')}>
        <ErrorState error={expense.error} onRetry={() => void expense.refetch()} />
      </Page>
    );
  }
  return (
    <ExpenseForm
      key={`${expense.data.id}-${expense.data.updated_at}`}
      source={expense.data}
      projectId={expense.data.project_id ?? ''}
      defaultVatPercent=""
      currency={settings.data?.default_currency ?? undefined}
    />
  );
}

/* ---------- Formulaire ---------- */

function ExpenseForm({
  source,
  projectId,
  defaultVatPercent,
  currency,
}: {
  source?: ExpenseDetail;
  projectId: string;
  defaultVatPercent: string;
  currency?: string;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const privileged = useCan('POST /expenses/{id}/validate');
  const categories = useExpenseCategories();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const attach = useAttachReceipt();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const today = toCompanyIsoDate();
  /** Dépense payée : seuls le titre, la catégorie et le projet changent encore. */
  const limited = source?.status === 'paid';
  /** Une occurrence générée ne peut pas devenir un modèle de récurrence. */
  const canRecur = privileged && !source?.parent_expense_id;

  const schema = useMemo(
    () =>
      z
        .object({
          title: z
            .string()
            .trim()
            .min(1, t('forms.required'))
            .max(150, t('forms.tooLong', { max: 150 })),
          supplier_name: z
            .string()
            .trim()
            .min(1, t('forms.required'))
            .max(150, t('forms.tooLong', { max: 150 })),
          category_id: z.string(),
          project_id: z.string(),
          user_id: z.string(),
          expense_date: z.string().min(1, t('forms.required')),
          due_date: z.string(),
          recurrence: z.enum(RECURRENCE_CHOICES as [RecurrenceChoice, ...RecurrenceChoice[]]),
          use_lines: z.boolean(),
          items: z.array(
            z.object({
              description: z
                .string()
                .trim()
                .min(1, t('forms.required'))
                .max(500, t('forms.tooLong', { max: 500 })),
              quantity: z.string().refine((value) => {
                const cents = toCents(value);
                return cents !== null && cents >= 1;
              }, t('expenses.validation.quantity')),
              unit_price: z.string().refine(isAmount, t('expenses.validation.amount')),
            }),
          ),
          amount_ht: z.string(),
          vat_mode: z.enum(VAT_MODES as [VatMode, ...VatMode[]]),
          vat_value: z.string(),
        })
        .superRefine((values, ctx) => {
          if (!privileged && values.expense_date > today) {
            ctx.addIssue({
              code: 'custom',
              path: ['expense_date'],
              message: t('expenses.validation.future'),
            });
          }
          if (values.due_date && values.due_date < values.expense_date) {
            ctx.addIssue({
              code: 'custom',
              path: ['due_date'],
              message: t('expenses.validation.dueBefore'),
            });
          }
          if (values.use_lines && values.items.length === 0) {
            ctx.addIssue({
              code: 'custom',
              path: ['items'],
              message: t('expenses.validation.noLines'),
            });
          }
          if (!values.use_lines && !(values.amount_ht.trim() && isAmount(values.amount_ht))) {
            ctx.addIssue({
              code: 'custom',
              path: ['amount_ht'],
              message: t('expenses.validation.amount'),
            });
          }
          const vat = values.vat_value.trim();
          if (vat && !(values.vat_mode === 'rate' ? isPercent(vat) : isAmount(vat))) {
            ctx.addIssue({
              code: 'custom',
              path: ['vat_value'],
              message: t(
                values.vat_mode === 'rate'
                  ? 'expenses.validation.percent'
                  : 'expenses.validation.amount',
              ),
            });
          }
        }),
    [t, privileged, today],
  );
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: source
      ? {
          title: source.title,
          supplier_name: source.supplier_name,
          category_id: source.category_id ?? NO_CATEGORY,
          project_id: source.project_id ?? '',
          user_id: source.user_id ?? '',
          expense_date: source.expense_date,
          due_date: source.due_date ?? '',
          recurrence: source.is_recurring && source.recurrence ? source.recurrence : 'none',
          use_lines: source.items.length > 0,
          items: source.items.map((item) => ({
            description: item.description,
            quantity: String(item.quantity),
            unit_price: String(item.unit_price),
          })),
          amount_ht: String(source.amount_ht),
          // Le serveur ne garde que le montant de TVA : on le reprend tel quel.
          vat_mode: 'amount',
          vat_value: String(source.vat_amount),
        }
      : {
          title: '',
          supplier_name: '',
          category_id: NO_CATEGORY,
          project_id: projectId,
          user_id: '',
          expense_date: today,
          due_date: '',
          recurrence: 'none',
          use_lines: false,
          items: [],
          amount_ht: '',
          vat_mode: 'rate',
          vat_value: defaultVatPercent,
        },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const lines = useFieldArray({ control: form.control, name: 'items' });
  const [useLines, items, amountHt, vatMode, vatValue] = useWatch({
    control: form.control,
    name: ['use_lines', 'items', 'amount_ht', 'vat_mode', 'vat_value'],
  });
  const preview = useMemo(
    () => previewExpense({ useLines, lines: items, amountHt, vatMode, vatValue }),
    [useLines, items, amountHt, vatMode, vatValue],
  );
  const money = (cents: number | null) =>
    cents === null ? '—' : formatMoney(cents / 100, currency);

  const pickReceipt = (file: File | undefined) => {
    setReceiptError(null);
    if (!file) return;
    const problem = checkUpload(file, 'receipt', t);
    if (problem) {
      setReceiptError(problem);
      return;
    }
    setReceiptFile(file);
  };

  /** Montants : lignes ou total HT, puis une seule indication de TVA (sinon le serveur refuse). */
  const amountsBody = (values: Values) => {
    const vat = values.vat_value.trim();
    const vatField = !vat
      ? { vat_amount: 0 }
      : values.vat_mode === 'rate'
        ? { vat_rate: percentToRate(vat) }
        : values.vat_mode === 'amount'
          ? { vat_amount: toApiAmount(vat) }
          : { amount_ttc: toApiAmount(vat) };
    const lineItems = values.items.map((item) => ({
      description: item.description.trim(),
      quantity: toApiAmount(item.quantity),
      unit_price: toApiAmount(item.unit_price),
    }));
    return values.use_lines
      ? { items: lineItems, ...vatField }
      : { amount_ht: toApiAmount(values.amount_ht), ...vatField };
  };

  const recurrenceBody = (values: Values) =>
    canRecur
      ? values.recurrence === 'none'
        ? { is_recurring: false }
        : { is_recurring: true, recurrence: values.recurrence }
      : {};

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const common = {
      title: values.title.trim(),
      category_id: values.category_id === NO_CATEGORY ? null : values.category_id,
      project_id: values.project_id || null,
    };
    try {
      if (source) {
        const body: UpdateExpenseInput = limited
          ? common
          : {
              ...common,
              supplier_name: values.supplier_name.trim(),
              expense_date: values.expense_date,
              ...(privileged
                ? { user_id: values.user_id || null, due_date: values.due_date || null }
                : {}),
              ...recurrenceBody(values),
              ...amountsBody(values),
              // Total saisi sans lignes : les anciennes lignes sont retirées.
              ...(values.use_lines ? {} : { items: [] }),
            };
        const saved = await update.mutateAsync({ id: source.id, body });
        toast.success(t('expenses.form.saved'));
        void navigate({ to: '/expenses/$expenseId', params: { expenseId: saved.id } });
        return;
      }

      // Un collaborateur ne renseigne ni la personne, ni l'échéance, ni la récurrence (sinon 403).
      const body: CreateExpenseInput = {
        ...common,
        supplier_name: values.supplier_name.trim(),
        expense_date: values.expense_date,
        ...(privileged
          ? {
              ...(values.user_id ? { user_id: values.user_id } : {}),
              due_date: values.due_date || null,
              ...recurrenceBody(values),
            }
          : {}),
        ...amountsBody(values),
      };
      const created = await create.mutateAsync({ key: keyFor(body), body });
      if (receiptFile) {
        try {
          const stored = await uploadFile({ file: receiptFile, purpose: 'receipt' });
          await attach.mutateAsync({ id: created.id, fileId: stored.id ?? '' });
        } catch (error) {
          toast.error(t('expenses.form.receiptFailed'), {
            description: uploadErrorMessage(error, t),
          });
        }
      }
      toast.success(privileged ? t('expenses.form.created') : t('expenses.form.createdClaim'));
      void navigate({ to: '/expenses/$expenseId', params: { expenseId: created.id } });
    } catch (error) {
      if (isApiError(error) && error.is('EXPENSE_LOCKED') && source) {
        void queryClient.invalidateQueries({ queryKey: expenseKeys.detail(source.id) });
      }
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  const backLink = source
    ? ({ to: '/expenses/$expenseId', params: { expenseId: source.id } } as const)
    : ({ to: '/expenses' } as const);

  return (
    <Page
      title={
        source
          ? t('expenses.form.editTitleNamed', { title: source.title })
          : privileged
            ? t('expenses.form.createTitle')
            : t('expenses.form.createClaimTitle')
      }
      description={privileged ? undefined : t('expenses.form.claimHint')}
      actions={
        <Button asChild variant="ghost">
          <Link {...backLink}>
            <ArrowLeft />
            {t('expenses.form.back')}
          </Link>
        </Button>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-6">
        {limited ? (
          <p className="rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
            {t('expenses.form.paidHint')}
          </p>
        ) : null}

        <Section title={t('expenses.form.general')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('expenses.fields.title')} error={errors.title?.message} required>
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  placeholder={t('expenses.form.titlePlaceholder')}
                  {...form.register('title')}
                />
              )}
            </Field>
            <Field
              label={t('expenses.fields.supplier')}
              error={errors.supplier_name?.message}
              required
            >
              {(control) => (
                <Input
                  {...control}
                  autoComplete="off"
                  disabled={limited}
                  {...form.register('supplier_name')}
                />
              )}
            </Field>
            <Controller
              control={form.control}
              name="category_id"
              render={({ field }) => (
                <Field label={t('expenses.fields.category')} error={errors.category_id?.message}>
                  {(control) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...control} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_CATEGORY}>{t('expenses.form.noCategory')}</SelectItem>
                        {(categories.data ?? []).map((category) => (
                          <SelectItem key={category.id} value={category.id ?? ''}>
                            {category.name}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="project_id"
              render={({ field }) => (
                <Field
                  label={t('expenses.fields.project')}
                  error={errors.project_id?.message}
                  description={t('expenses.form.projectHint')}
                >
                  {(control) => (
                    <ProjectPicker
                      {...control}
                      clearable
                      placeholder={t('expenses.form.noProject')}
                      value={field.value || null}
                      onChange={(id) => field.onChange(id ?? '')}
                    />
                  )}
                </Field>
              )}
            />
            <Controller
              control={form.control}
              name="expense_date"
              render={({ field }) => (
                <Field
                  label={t('expenses.fields.date')}
                  error={errors.expense_date?.message}
                  required
                >
                  {(control) => (
                    <DateField
                      {...control}
                      disabled={limited}
                      max={privileged ? undefined : today}
                      value={field.value}
                      onChange={field.onChange}
                    />
                  )}
                </Field>
              )}
            />
            {privileged ? (
              <>
                <Controller
                  control={form.control}
                  name="due_date"
                  render={({ field }) => (
                    <Field label={t('expenses.fields.dueDate')} error={errors.due_date?.message}>
                      {(control) => (
                        <DateField
                          {...control}
                          disabled={limited}
                          value={field.value}
                          onChange={field.onChange}
                        />
                      )}
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="user_id"
                  render={({ field }) => (
                    <Field
                      label={t('expenses.fields.user')}
                      error={errors.user_id?.message}
                      description={t('expenses.form.userHint')}
                    >
                      {(control) => (
                        <UserPicker
                          {...control}
                          clearable
                          disabled={limited}
                          placeholder={t('expenses.company')}
                          value={field.value || null}
                          onChange={(id) => field.onChange(id ?? '')}
                        />
                      )}
                    </Field>
                  )}
                />
                {canRecur ? (
                  <Controller
                    control={form.control}
                    name="recurrence"
                    render={({ field }) => (
                      <Field
                        label={t('expenses.fields.recurrence')}
                        error={errors.recurrence?.message}
                        description={t('expenses.form.recurrenceHint')}
                      >
                        {(control) => (
                          <Select
                            disabled={limited}
                            value={field.value}
                            onValueChange={(value) => {
                              const choice = RECURRENCE_CHOICES.find((item) => item === value);
                              if (choice) field.onChange(choice);
                            }}
                          >
                            <SelectTrigger {...control} className="w-full">
                              <SelectValue />
                            </SelectTrigger>
                            <SelectContent>
                              {RECURRENCE_CHOICES.map((item) => (
                                <SelectItem key={item} value={item}>
                                  {t(`expenses.recurrence.${item}` as const)}
                                </SelectItem>
                              ))}
                            </SelectContent>
                          </Select>
                        )}
                      </Field>
                    )}
                  />
                ) : null}
              </>
            ) : null}
          </div>
        </Section>

        <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
          <Section title={t('expenses.form.amounts')} description={t('expenses.form.amountsHint')}>
            <fieldset disabled={limited} className="min-w-0 space-y-4">
              <legend className="sr-only">{t('expenses.form.amounts')}</legend>
              <Controller
                control={form.control}
                name="use_lines"
                render={({ field }) => (
                  <label className="flex items-center gap-2 text-sm">
                    <Checkbox
                      checked={field.value}
                      onCheckedChange={(checked) => {
                        const next = checked === true;
                        field.onChange(next);
                        if (next && lines.fields.length === 0) {
                          lines.append({
                            description: '',
                            quantity: '1',
                            unit_price: form.getValues('amount_ht'),
                          });
                        }
                      }}
                    />
                    {t('expenses.form.useLines')}
                  </label>
                )}
              />
              {useLines ? (
                <div className="space-y-3">
                  <ol className="space-y-2">
                    {lines.fields.map((line, index) => {
                      const lineErrors = errors.items?.[index];
                      return (
                        <li
                          key={line.id}
                          aria-label={t('expenses.lines.lineLabel', { number: index + 1 })}
                          className="grid gap-2 rounded-lg border border-border p-3 sm:grid-cols-[1fr_6rem_9rem_7rem_auto] sm:items-start"
                        >
                          <div className="space-y-1">
                            <Input
                              aria-label={t('expenses.lines.description', { number: index + 1 })}
                              placeholder={t('expenses.lines.descriptionPlaceholder')}
                              aria-invalid={lineErrors?.description ? true : undefined}
                              {...form.register(`items.${index}.description`)}
                            />
                            {lineErrors?.description?.message ? (
                              <p className="text-xs text-destructive">
                                {lineErrors.description.message}
                              </p>
                            ) : null}
                          </div>
                          <div className="space-y-1">
                            <Input
                              inputMode="decimal"
                              className="text-right tabular-nums"
                              aria-label={t('expenses.lines.quantity', { number: index + 1 })}
                              aria-invalid={lineErrors?.quantity ? true : undefined}
                              {...form.register(`items.${index}.quantity`)}
                            />
                            {lineErrors?.quantity?.message ? (
                              <p className="text-xs text-destructive">
                                {lineErrors.quantity.message}
                              </p>
                            ) : null}
                          </div>
                          <div className="space-y-1">
                            <Controller
                              control={form.control}
                              name={`items.${index}.unit_price`}
                              render={({ field }) => (
                                <MoneyField
                                  aria-label={t('expenses.lines.unitPrice', { number: index + 1 })}
                                  currency={currency}
                                  decimals={2}
                                  value={field.value}
                                  onChange={field.onChange}
                                  onBlur={field.onBlur}
                                  aria-invalid={lineErrors?.unit_price ? true : undefined}
                                />
                              )}
                            />
                            {lineErrors?.unit_price?.message ? (
                              <p className="text-xs text-destructive">
                                {lineErrors.unit_price.message}
                              </p>
                            ) : null}
                          </div>
                          <p className="pt-2 text-right text-sm font-medium tabular-nums">
                            {money(preview.lines[index] ?? null)}
                          </p>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            aria-label={t('expenses.lines.remove', { number: index + 1 })}
                            onClick={() => lines.remove(index)}
                          >
                            <Trash2 />
                          </Button>
                        </li>
                      );
                    })}
                  </ol>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => lines.append({ description: '', quantity: '1', unit_price: '' })}
                  >
                    <Plus />
                    {t('expenses.lines.add')}
                  </Button>
                  {errors.items?.message || errors.items?.root?.message ? (
                    <p className="text-sm text-destructive">
                      {errors.items.message ?? errors.items.root?.message}
                    </p>
                  ) : null}
                </div>
              ) : (
                <Controller
                  control={form.control}
                  name="amount_ht"
                  render={({ field }) => (
                    <Field
                      label={t('expenses.fields.amountHt')}
                      error={errors.amount_ht?.message}
                      required
                    >
                      {(control) => (
                        <MoneyField
                          {...control}
                          currency={currency}
                          decimals={2}
                          value={field.value}
                          onChange={field.onChange}
                          onBlur={field.onBlur}
                        />
                      )}
                    </Field>
                  )}
                />
              )}
              <div className="grid gap-3 sm:grid-cols-[12rem_1fr]">
                <Controller
                  control={form.control}
                  name="vat_mode"
                  render={({ field }) => (
                    <Field label={t('expenses.form.vatMode')}>
                      {(control) => (
                        <Select
                          value={field.value}
                          onValueChange={(value) => {
                            const mode = VAT_MODES.find((item) => item === value);
                            if (!mode) return;
                            field.onChange(mode);
                            form.setValue('vat_value', '');
                          }}
                        >
                          <SelectTrigger {...control} className="w-full">
                            <SelectValue />
                          </SelectTrigger>
                          <SelectContent>
                            {VAT_MODES.map((mode) => (
                              <SelectItem key={mode} value={mode}>
                                {t(`expenses.vatMode.${mode}` as const)}
                              </SelectItem>
                            ))}
                          </SelectContent>
                        </Select>
                      )}
                    </Field>
                  )}
                />
                <Controller
                  control={form.control}
                  name="vat_value"
                  render={({ field }) => (
                    <Field
                      label={t(`expenses.vatValue.${vatMode}` as const)}
                      error={errors.vat_value?.message}
                      description={t('expenses.form.vatEmptyHint')}
                    >
                      {(control) =>
                        vatMode === 'rate' ? (
                          <Input
                            {...control}
                            inputMode="decimal"
                            className="text-right tabular-nums"
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                          />
                        ) : (
                          <MoneyField
                            {...control}
                            currency={currency}
                            decimals={2}
                            value={field.value}
                            onChange={field.onChange}
                            onBlur={field.onBlur}
                          />
                        )
                      }
                    </Field>
                  )}
                />
              </div>
            </fieldset>
          </Section>

          <div className="space-y-6">
            <Section title={t('expenses.form.totals')}>
              <dl className="space-y-1 text-sm">
                <Row label={t('expenses.fields.amountHt')} value={money(preview.ht)} />
                <Row label={t('expenses.fields.vat')} value={money(preview.vat)} muted />
                <div className="flex items-baseline justify-between border-t border-border pt-2 text-base font-semibold">
                  <dt>{t('expenses.fields.amountTtc')}</dt>
                  <dd className="tabular-nums">{money(preview.ttc)}</dd>
                </div>
              </dl>
              {preview.ttcBelowHt ? (
                <p className="text-xs text-destructive">{t('expenses.form.ttcBelowHt')}</p>
              ) : null}
              <p className="text-xs text-muted-foreground">{t('expenses.form.previewNote')}</p>
            </Section>

            {source ? null : (
              <Section
                title={t('expenses.receipt.title')}
                description={t('expenses.receipt.formHint')}
              >
                <input
                  ref={fileInput}
                  type="file"
                  accept="image/jpeg,image/png,image/webp,application/pdf"
                  className="sr-only"
                  tabIndex={-1}
                  aria-hidden
                  onChange={(event) => {
                    pickReceipt(event.target.files?.[0]);
                    event.target.value = '';
                  }}
                />
                {receiptFile ? (
                  <div className="flex items-center justify-between gap-2 rounded-md border border-border px-3 py-2 text-sm">
                    <span className="flex min-w-0 items-center gap-2">
                      <Paperclip className="size-4 shrink-0 text-muted-foreground" />
                      <span className="truncate">{receiptFile.name}</span>
                      <span className="shrink-0 text-xs text-muted-foreground">
                        {formatBytes(receiptFile.size)}
                      </span>
                    </span>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('expenses.receipt.removePicked', { name: receiptFile.name })}
                      onClick={() => setReceiptFile(null)}
                    >
                      <X />
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => fileInput.current?.click()}
                  >
                    <Paperclip />
                    {t('expenses.receipt.pick')}
                  </Button>
                )}
                {receiptError ? (
                  <p className={cn('text-xs text-destructive')}>{receiptError}</p>
                ) : null}
              </Section>
            )}
          </div>
        </div>

        <FormError message={formError} />
        <div className="flex flex-wrap justify-end gap-2">
          <Button asChild variant="outline">
            <Link {...backLink}>{t('actions.cancel')}</Link>
          </Button>
          <Button type="submit" disabled={isSubmitting || (source !== undefined && !isDirty)}>
            {isSubmitting
              ? t('actions.working')
              : source
                ? t('expenses.form.save')
                : privileged
                  ? t('expenses.form.submit')
                  : t('expenses.form.submitClaim')}
          </Button>
        </div>
      </form>
    </Page>
  );
}

function Row({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div
      className={cn('flex items-baseline justify-between gap-4', muted && 'text-muted-foreground')}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}
