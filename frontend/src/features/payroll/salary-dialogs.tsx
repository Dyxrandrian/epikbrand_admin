import { useEffect, useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Download, Plus, Trash2 } from 'lucide-react';
import { Controller, useFieldArray, useForm, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import type { TFunction } from 'i18next';
import { z } from 'zod';
import { errorMessage } from '@/api/error-message';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { MoneyField } from '@/components/forms/money-field';
import { UserPicker } from '@/components/pickers/pickers';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatMoney, toCompanyIsoDate } from '@/lib/format';
import { useIntentKey } from '@/lib/use-intent-key';
import {
  fetchSalaryPdf,
  ITEM_TYPES,
  PAYMENT_METHODS,
  useCreateSalary,
  useGenerateSalaries,
  usePaySalary,
  useUpdateSalary,
  type GenerationResult,
  type ItemType,
  type SalaryDetail,
} from './payroll-api';
import { amountToText, toAmount } from './payroll-math';

const CODE = /^[A-Za-z][A-Za-z0-9_]{1,49}$/;
export const currentMonth = () => toCompanyIsoDate().slice(0, 7);

function DialogShell({
  open,
  onOpenChange,
  wide,
  children,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  wide?: boolean;
  children: React.ReactNode;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={wide ? 'max-h-[90vh] overflow-y-auto sm:max-w-3xl' : 'sm:max-w-md'}>
        {open ? children : null}
      </DialogContent>
    </Dialog>
  );
}

/* ---------- Génération mensuelle ---------- */

export function GenerateDialog({
  open,
  onOpenChange,
  onGenerated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onGenerated: (month: string) => void;
}) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange}>
      <GenerateForm onClose={() => onOpenChange(false)} onGenerated={onGenerated} />
    </DialogShell>
  );
}

function GenerateForm({
  onClose,
  onGenerated,
}: {
  onClose: () => void;
  onGenerated: (month: string) => void;
}) {
  const { t } = useTranslation();
  const generate = useGenerateSalaries();
  const keyFor = useIntentKey();
  const [month, setMonth] = useState(currentMonth());
  const [carry, setCarry] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<GenerationResult | null>(null);
  const max = currentMonth();
  const invalid = !/^\d{4}-(0[1-9]|1[0-2])$/.test(month) || month > max;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (invalid) return;
    setError(null);
    const body = { month, carry_manual_lines: carry };
    try {
      const done = await generate.mutateAsync({ key: keyFor(body), body });
      setResult(done);
      onGenerated(month);
      toast.success(t('payroll.generate.done', { count: done.created.length }));
    } catch (caught) {
      setError(errorMessage(caught, t));
    }
  };

  if (result) return <GenerationReport result={result} onClose={onClose} />;

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('payroll.generate.title')}</DialogTitle>
        <DialogDescription>{t('payroll.generate.description')}</DialogDescription>
      </DialogHeader>
      <Field
        label={t('payroll.fields.month')}
        error={invalid ? t('payroll.generate.invalidMonth') : undefined}
        required
      >
        {(control) => (
          <Input
            {...control}
            type="month"
            max={max}
            value={month}
            onChange={(event) => setMonth(event.target.value)}
          />
        )}
      </Field>
      <div className="flex items-start gap-2">
        <Checkbox
          id="carry-lines"
          checked={carry}
          onCheckedChange={(checked) => setCarry(checked === true)}
        />
        <div className="space-y-0.5">
          <Label htmlFor="carry-lines" className="font-normal">
            {t('payroll.generate.carry')}
          </Label>
          <p className="text-xs text-muted-foreground">{t('payroll.generate.carryHint')}</p>
        </div>
      </div>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={generate.isPending} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={generate.isPending || invalid}>
          {generate.isPending ? t('actions.working') : t('payroll.generate.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function GenerationReport({ result, onClose }: { result: GenerationResult; onClose: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('payroll.generate.reportTitle', { month: result.month })}</DialogTitle>
        <DialogDescription>
          {t('payroll.generate.report', {
            created: result.created.length,
            existing: result.already_existing,
            skipped: result.skipped.length,
          })}
        </DialogDescription>
      </DialogHeader>
      {result.created.length > 0 ? (
        <ul className="max-h-48 divide-y divide-border overflow-y-auto rounded-md border border-border text-sm">
          {result.created.map((item) => (
            <li key={item.salary_id} className="flex justify-between gap-2 px-3 py-1.5">
              <span>{item.name}</span>
              <span className="tabular-nums">{formatMoney(item.net_salary)}</span>
            </li>
          ))}
        </ul>
      ) : null}
      {result.skipped.length > 0 ? (
        <div role="note" className="space-y-1 rounded-md bg-warning-bg px-3 py-2 text-sm">
          <p className="font-medium text-warning">{t('payroll.generate.skippedTitle')}</p>
          <ul className="space-y-0.5">
            {result.skipped.map((item) => (
              <li key={item.user_id}>
                {item.name} — {t(`payroll.generate.reasons.${item.reason}` as const)}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
      <DialogFooter>
        <Button onClick={onClose}>{t('payroll.generate.close')}</Button>
      </DialogFooter>
    </div>
  );
}

/* ---------- Bulletin : création et modification ---------- */

interface LineValue {
  type: ItemType;
  code: string;
  label: string;
  amount: string;
}
interface SalaryFormValues {
  user_id: string;
  month: string;
  base_salary: string;
  dependents_count: string;
  items: LineValue[];
  notes: string;
}

function salarySchema(tr: TFunction, creating: boolean) {
  const line = z.object({
    type: z.enum(ITEM_TYPES),
    code: z.string().trim().regex(CODE, tr('payroll.lines.codeInvalid')),
    label: z.string().trim().min(1, tr('forms.required')).max(255),
    amount: z
      .string()
      .trim()
      .min(1, tr('forms.required'))
      .refine((value) => toAmount(value) !== null, tr('payroll.lines.amountInvalid')),
  });
  return z.object({
    user_id: creating ? z.string().min(1, tr('forms.required')) : z.string(),
    month: creating
      ? z
          .string()
          .regex(/^\d{4}-(0[1-9]|1[0-2])$/, tr('payroll.generate.invalidMonth'))
          .refine((value) => value <= currentMonth(), tr('payroll.generate.invalidMonth'))
      : z.string(),
    base_salary: z
      .string()
      .refine(
        (value) => !value.trim() || toAmount(value) !== null,
        tr('payroll.lines.amountInvalid'),
      ),
    dependents_count: z
      .string()
      .refine(
        (value) => !value.trim() || /^\d{1,2}$/.test(value.trim()),
        tr('payroll.fields.dependentsInvalid'),
      ),
    items: z.array(line).max(50),
    notes: z.string().max(2000),
  });
}

export function SalaryFormDialog({
  open,
  onOpenChange,
  salary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Absent : création. */
  salary?: SalaryDetail;
}) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange} wide>
      <SalaryForm salary={salary} onClose={() => onOpenChange(false)} />
    </DialogShell>
  );
}

function SalaryForm({ salary, onClose }: { salary?: SalaryDetail; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const create = useCreateSalary();
  const update = useUpdateSalary();
  const creating = !salary;
  const [formError, setFormError] = useState<string | null>(null);
  const schema = useMemo(() => salarySchema(t, creating), [t, creating]);
  const form = useForm<SalaryFormValues>({
    resolver: zodResolver(schema),
    defaultValues: {
      user_id: '',
      month: currentMonth(),
      base_salary: amountToText(salary?.base_salary),
      dependents_count: salary ? String(salary.dependents_count) : '',
      items: (salary?.items ?? [])
        .filter((item) => item.is_manual)
        .map((item) => ({
          type: item.type,
          code: item.code,
          label: item.label,
          amount: amountToText(item.amount),
        })),
      notes: salary?.notes ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const items = values.items.map((line) => ({
      type: line.type,
      code: line.code.trim().toUpperCase(),
      label: line.label.trim(),
      amount: toAmount(line.amount) ?? 0,
    }));
    const base = toAmount(values.base_salary);
    const dependents = values.dependents_count.trim() ? Number(values.dependents_count) : undefined;
    const notes = values.notes.trim() || null;
    try {
      if (creating) {
        const created = await create.mutateAsync({
          user_id: values.user_id,
          month: values.month,
          ...(base === null ? {} : { base_salary: base }),
          ...(dependents === undefined ? {} : { dependents_count: dependents }),
          items,
          notes,
        });
        toast.success(t('payroll.form.created'));
        onClose();
        void navigate({ to: '/payroll/$salaryId', params: { salaryId: created.id } });
      } else {
        await update.mutateAsync({
          id: salary.id,
          body: {
            ...(base === null ? {} : { base_salary: base }),
            ...(dependents === undefined ? {} : { dependents_count: dependents }),
            items,
            notes,
          },
        });
        toast.success(t('payroll.form.updated'));
        onClose();
      }
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {creating
            ? t('payroll.form.createTitle')
            : t('payroll.form.editTitle', {
                name: salary.employee?.name ?? '',
                month: salary.month_label,
              })}
        </DialogTitle>
        <DialogDescription>{t('payroll.form.description')}</DialogDescription>
      </DialogHeader>

      {creating ? (
        <div className="grid gap-4 sm:grid-cols-2">
          <Controller
            control={form.control}
            name="user_id"
            render={({ field }) => (
              <Field label={t('payroll.fields.employee')} error={errors.user_id?.message} required>
                {() => (
                  <UserPicker
                    value={field.value || null}
                    onChange={(id) => field.onChange(id ?? '')}
                    placeholder={t('payroll.form.chooseEmployee')}
                  />
                )}
              </Field>
            )}
          />
          <Field label={t('payroll.fields.month')} error={errors.month?.message} required>
            {(control) => (
              <Input {...control} type="month" max={currentMonth()} {...form.register('month')} />
            )}
          </Field>
        </div>
      ) : null}

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="base_salary"
          render={({ field }) => (
            <Field
              label={t('payroll.fields.baseSalary')}
              description={creating ? t('payroll.form.baseHint') : undefined}
              error={errors.base_salary?.message}
            >
              {(control) => (
                <MoneyField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Field
          label={t('payroll.fields.dependents')}
          description={creating ? t('payroll.form.dependentsHint') : undefined}
          error={errors.dependents_count?.message}
        >
          {(control) => (
            <Input {...control} inputMode="numeric" {...form.register('dependents_count')} />
          )}
        </Field>
      </div>

      <ManualLinesEditor control={form.control} errors={errors} register={form.register} />

      <Field label={t('payroll.fields.notes')} error={errors.notes?.message}>
        {(control) => <Textarea {...control} rows={2} {...form.register('notes')} />}
      </Field>
      <p className="text-xs text-muted-foreground">{t('payroll.form.recomputeHint')}</p>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting
            ? t('actions.working')
            : creating
              ? t('payroll.form.create')
              : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function ManualLinesEditor({
  control,
  errors,
  register,
}: {
  control: Control<SalaryFormValues>;
  errors: ReturnType<typeof useForm<SalaryFormValues>>['formState']['errors'];
  register: ReturnType<typeof useForm<SalaryFormValues>>['register'];
}) {
  const { t } = useTranslation();
  const lines = useFieldArray({ control, name: 'items' });
  return (
    <fieldset className="space-y-2">
      <legend className="text-sm font-medium">{t('payroll.lines.title')}</legend>
      <p className="text-xs text-muted-foreground">{t('payroll.lines.hint')}</p>
      {lines.fields.map((line, index) => {
        const lineErrors = errors.items?.[index];
        return (
          <div
            key={line.id}
            className="grid gap-2 sm:grid-cols-[8rem_8rem_1fr_9rem_auto] sm:items-start"
          >
            <Controller
              control={control}
              name={`items.${index}.type`}
              render={({ field }) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => {
                    const type = ITEM_TYPES.find((item) => item === value);
                    if (type) field.onChange(type);
                  }}
                >
                  <SelectTrigger aria-label={t('payroll.lines.type')} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {ITEM_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {t(`payroll.itemTypes.${type}` as const)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            <div>
              <Input
                aria-label={t('payroll.lines.code')}
                placeholder={t('payroll.lines.codePlaceholder')}
                aria-invalid={lineErrors?.code ? true : undefined}
                className="uppercase"
                {...register(`items.${index}.code`)}
              />
              {lineErrors?.code ? (
                <p className="mt-1 text-xs text-destructive">{lineErrors.code.message}</p>
              ) : null}
            </div>
            <div>
              <Input
                aria-label={t('payroll.lines.label')}
                placeholder={t('payroll.lines.labelPlaceholder')}
                aria-invalid={lineErrors?.label ? true : undefined}
                {...register(`items.${index}.label`)}
              />
              {lineErrors?.label ? (
                <p className="mt-1 text-xs text-destructive">{lineErrors.label.message}</p>
              ) : null}
            </div>
            <Controller
              control={control}
              name={`items.${index}.amount`}
              render={({ field }) => (
                <div>
                  <MoneyField
                    aria-label={t('payroll.lines.amount')}
                    aria-invalid={lineErrors?.amount ? true : undefined}
                    value={field.value}
                    onChange={field.onChange}
                  />
                  {lineErrors?.amount ? (
                    <p className="mt-1 text-xs text-destructive">{lineErrors.amount.message}</p>
                  ) : null}
                </div>
              )}
            />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              aria-label={t('payroll.lines.remove', { index: index + 1 })}
              onClick={() => lines.remove(index)}
            >
              <Trash2 />
            </Button>
          </div>
        );
      })}
      <Button
        type="button"
        variant="outline"
        size="sm"
        disabled={lines.fields.length >= 50}
        onClick={() => lines.append({ type: 'earning', code: '', label: '', amount: '' })}
      >
        <Plus />
        {t('payroll.lines.add')}
      </Button>
    </fieldset>
  );
}

/* ---------- Paiement ---------- */

export function PaySalaryDialog({
  open,
  onOpenChange,
  salary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salary: SalaryDetail;
}) {
  return (
    <DialogShell open={open} onOpenChange={onOpenChange}>
      <PayForm salary={salary} onClose={() => onOpenChange(false)} />
    </DialogShell>
  );
}

function PayForm({ salary, onClose }: { salary: SalaryDetail; onClose: () => void }) {
  const { t } = useTranslation();
  const pay = usePaySalary();
  const keyFor = useIntentKey();
  const [formError, setFormError] = useState<string | null>(null);
  const today = toCompanyIsoDate();
  const schema = z.object({
    payment_date: z
      .string()
      .min(1, t('forms.required'))
      .refine((value) => value <= today, t('payroll.pay.future')),
    method: z.enum(PAYMENT_METHODS),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { payment_date: today, method: 'virement' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await pay.mutateAsync({ id: salary.id, key: keyFor(values), body: values });
      toast.success(t('payroll.pay.done', { name: salary.employee?.name ?? '' }));
      onClose();
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {t('payroll.pay.title', { name: salary.employee?.name ?? '', month: salary.month_label })}
        </DialogTitle>
        <DialogDescription>
          {t('payroll.pay.description', {
            amount: formatMoney(salary.net_salary, salary.currency),
          })}
        </DialogDescription>
      </DialogHeader>
      <Controller
        control={form.control}
        name="payment_date"
        render={({ field }) => (
          <Field label={t('payroll.pay.date')} error={errors.payment_date?.message} required>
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
          <Field label={t('payroll.pay.method')} error={errors.method?.message} required>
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
                      {t(`payroll.methods.${method}` as const)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />
      <p className="text-xs text-muted-foreground">{t('payroll.pay.final')}</p>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('payroll.pay.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- PDF ---------- */

/**
 * R13 : le PDF n'est jamais mis en cache (gcTime 0) ; son URL locale est révoquée à la fermeture.
 */
export function SalaryPdfDialog({
  open,
  onOpenChange,
  salary,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  salary: SalaryDetail;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex h-[90vh] flex-col sm:max-w-4xl">
        {open ? <PdfViewer salary={salary} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function PdfViewer({ salary }: { salary: SalaryDetail }) {
  const { t } = useTranslation();
  const pdf = useQuery({
    queryKey: ['payroll', 'pdf', salary.id, salary.updated_at],
    queryFn: () => fetchSalaryPdf(salary.id),
    gcTime: 0,
    staleTime: 0,
    retry: false,
  });
  const url = useMemo(() => (pdf.data ? URL.createObjectURL(pdf.data) : null), [pdf.data]);
  useEffect(() => {
    if (!url) return undefined;
    return () => URL.revokeObjectURL(url);
  }, [url]);
  const title = t('payroll.pdf.title', {
    name: salary.employee?.name ?? '',
    month: salary.month_label,
  });
  const fileName = `${t('payroll.pdf.file')}-${salary.month}.pdf`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{t('payroll.pdf.description')}</DialogDescription>
      </DialogHeader>
      <div className="min-h-0 flex-1 overflow-hidden rounded-md border border-border bg-muted">
        {pdf.isPending ? (
          <LoadingState className="p-4" />
        ) : pdf.isError ? (
          <ErrorState error={pdf.error} onRetry={() => void pdf.refetch()} className="p-4" />
        ) : url ? (
          <iframe title={title} src={url} className="h-full w-full" />
        ) : null}
      </div>
      <DialogFooter>
        {url ? (
          <Button asChild>
            <a href={url} download={fileName}>
              <Download />
              {t('payroll.pdf.download')}
            </a>
          </Button>
        ) : null}
      </DialogFooter>
    </>
  );
}
