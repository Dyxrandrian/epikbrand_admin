import { useMemo, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Download, Pencil, Plus, Trash2 } from 'lucide-react';
import type { TFunction } from 'i18next';
import {
  Controller,
  useFieldArray,
  useForm,
  useWatch,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { MoneyField } from '@/components/forms/money-field';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Badge } from '@/components/ui/badge';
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
import { formatDate, formatMoney, formatPercent, toCompanyIsoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  ITEM_TYPES,
  RULE_BASES,
  RULE_TYPES,
  useApplyPreset,
  useDeleteRule,
  usePayrollRules,
  useSaveRule,
  type CreateRuleInput,
  type ItemType,
  type PayrollRule,
  type PresetResult,
  type RuleBase,
  type RuleType,
} from './payroll-api';
import {
  amountToText,
  parseCents,
  parsePercentBasisPoints,
  percentToRate,
  previewProgressive,
  rateToPercent,
  toAmount,
} from './payroll-math';

/** Règles de paie : gains et retenues appliqués à chaque bulletin, versionnés par dates. */
export function RulesTab() {
  const { t } = useTranslation();
  const rules = usePayrollRules();
  const remove = useDeleteRule();
  const preset = useApplyPreset();
  const [editing, setEditing] = useState<PayrollRule | 'new' | null>(null);
  const [removing, setRemoving] = useState<PayrollRule | null>(null);
  const [installing, setInstalling] = useState(false);
  const [installed, setInstalled] = useState<PresetResult | null>(null);

  return (
    <section aria-label={t('payroll.tabs.rules')} className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <p className="max-w-2xl text-sm text-muted-foreground">{t('payroll.rules.hint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button variant="outline" onClick={() => setInstalling(true)}>
            <Download />
            {t('payroll.rules.preset')}
          </Button>
          <Button onClick={() => setEditing('new')}>
            <Plus />
            {t('payroll.rules.create')}
          </Button>
        </div>
      </div>

      {installed ? (
        <div role="note" className="rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
          <p className="font-medium">{installed.label}</p>
          <p className="text-muted-foreground">
            {t('payroll.rules.presetResult', {
              created: installed.created.length,
              skipped: installed.skipped.length,
            })}
            {installed.skipped.length > 0
              ? ` (${installed.skipped
                  .map(
                    (item) => `${item.code} : ${t(`payroll.rules.skip.${item.reason}` as const)}`,
                  )
                  .join(', ')})`
              : ''}
          </p>
        </div>
      ) : null}

      {rules.isPending ? (
        <LoadingState />
      ) : rules.isError ? (
        <ErrorState error={rules.error} onRetry={() => void rules.refetch()} />
      ) : rules.data.length === 0 ? (
        <EmptyState
          icon={Download}
          title={t('payroll.rules.empty')}
          description={t('payroll.rules.emptyHint')}
        />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <caption className="sr-only">{t('payroll.tabs.rules')}</caption>
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('payroll.rules.fields.rule')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('payroll.rules.fields.computation')}
                </th>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('payroll.rules.fields.validity')}
                </th>
                <th scope="col" className="px-3 py-2">
                  <span className="sr-only">{t('payroll.fields.actions')}</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {rules.data.map((rule) => (
                <tr
                  key={rule.id}
                  className={cn('border-t border-border', !rule.is_active && 'opacity-60')}
                >
                  <th scope="row" className="px-3 py-2 text-left align-top font-normal">
                    <span className="block font-medium">{rule.label}</span>
                    <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                      {rule.code} · {t(`payroll.itemTypes.${rule.item_type}` as const)}
                      {rule.reduces_taxable_income ? ` · ${t('payroll.rules.reducesShort')}` : ''}
                      {!rule.is_active ? (
                        <Badge variant="outline">{t('payroll.rules.inactive')}</Badge>
                      ) : null}
                    </span>
                  </th>
                  <td className="px-3 py-2 align-top">{describeRule(rule, t)}</td>
                  <td className="px-3 py-2 align-top whitespace-nowrap text-muted-foreground">
                    {rule.effective_to
                      ? t('payroll.rules.validityRange', {
                          from: formatDate(rule.effective_from),
                          to: formatDate(rule.effective_to),
                        })
                      : t('payroll.rules.validityFrom', { from: formatDate(rule.effective_from) })}
                  </td>
                  <td className="px-3 py-2 text-right align-top whitespace-nowrap">
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('payroll.rules.editNamed', { label: rule.label })}
                      onClick={() => setEditing(rule)}
                    >
                      <Pencil />
                    </Button>
                    <Button
                      variant="ghost"
                      size="icon"
                      aria-label={t('payroll.rules.removeNamed', { label: rule.label })}
                      onClick={() => setRemoving(rule)}
                    >
                      <Trash2 />
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          {editing ? (
            <RuleForm
              rule={editing === 'new' ? undefined : editing}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onOpenChange={(open) => !open && setRemoving(null)}
        title={t('payroll.rules.removeTitle', { label: removing?.label ?? '' })}
        description={t('payroll.rules.removeDescription')}
        confirmLabel={t('payroll.rules.remove')}
        tone="destructive"
        onConfirm={async () => {
          if (!removing) return;
          await remove.mutateAsync(removing.id);
          toast.success(t('payroll.rules.removed'));
        }}
      />
      <ConfirmDialog
        open={installing}
        onOpenChange={setInstalling}
        title={t('payroll.rules.presetTitle')}
        description={t('payroll.rules.presetDescription')}
        confirmLabel={t('payroll.rules.presetConfirm')}
        onConfirm={async () => {
          const result = await preset.mutateAsync();
          setInstalled(result);
          toast.success(t('payroll.rules.presetDone', { count: result.created.length }));
        }}
      />
    </section>
  );
}

/** « 1 % du brut, plafonné à 2 400 000 Ar », « Barème en 5 tranches », « 50 000 Ar ». */
function describeRule(rule: PayrollRule, t: TFunction): string {
  if (rule.rule_type === 'fixed') return formatMoney(rule.fixed_amount ?? 0);
  const base = rule.base_kind ? t(`payroll.rules.bases.${rule.base_kind}` as const) : '';
  const parts: string[] =
    rule.rule_type === 'rate'
      ? [t('payroll.rules.describe.rate', { rate: formatPercent(rule.rate ?? 0), base })]
      : [t('payroll.rules.describe.progressive', { count: rule.brackets?.length ?? 0, base })];
  if (rule.base_cap !== null)
    parts.push(t('payroll.rules.describe.cap', { amount: formatMoney(rule.base_cap) }));
  if (rule.family_reduction > 0)
    parts.push(t('payroll.rules.describe.family', { amount: formatMoney(rule.family_reduction) }));
  if (rule.minimum_amount !== null)
    parts.push(t('payroll.rules.describe.minimum', { amount: formatMoney(rule.minimum_amount) }));
  return parts.join(' · ');
}

/* ---------- Éditeur ---------- */

interface BracketValue {
  up_to: string;
  rate: string;
}
interface RuleFormValues {
  code: string;
  label: string;
  item_type: ItemType;
  rule_type: RuleType;
  base_kind: RuleBase | '';
  rate: string;
  fixed_amount: string;
  base_cap: string;
  rounding_step: string;
  brackets: BracketValue[];
  family_reduction: string;
  minimum_amount: string;
  reduces_taxable_income: boolean;
  position: string;
  effective_from: string;
  effective_to: string;
  is_active: boolean;
}

const optionalAmount = (t: TFunction) =>
  z
    .string()
    .refine((value) => !value.trim() || toAmount(value) !== null, t('payroll.lines.amountInvalid'));

function ruleSchema(t: TFunction) {
  return z
    .object({
      code: z
        .string()
        .trim()
        .regex(/^[A-Za-z][A-Za-z0-9_]{1,49}$/, t('payroll.lines.codeInvalid')),
      label: z.string().trim().min(1, t('forms.required')).max(255),
      item_type: z.enum(ITEM_TYPES),
      rule_type: z.enum(RULE_TYPES),
      base_kind: z.union([z.enum(RULE_BASES), z.literal('')]),
      rate: z.string(),
      fixed_amount: optionalAmount(t),
      base_cap: optionalAmount(t),
      rounding_step: optionalAmount(t),
      brackets: z.array(z.object({ up_to: z.string(), rate: z.string() })).max(30),
      family_reduction: optionalAmount(t),
      minimum_amount: optionalAmount(t),
      reduces_taxable_income: z.boolean(),
      position: z
        .string()
        .trim()
        .regex(/^\d{1,5}$/, t('payroll.rules.positionInvalid')),
      effective_from: z.string().min(1, t('forms.required')),
      effective_to: z.string(),
      is_active: z.boolean(),
    })
    .superRefine((values, ctx) => {
      const issue = (path: (string | number)[], message: string) =>
        ctx.addIssue({ code: 'custom', path, message });
      const earning = values.item_type === 'earning';
      if (values.effective_to && values.effective_to < values.effective_from)
        issue(['effective_to'], t('payroll.rules.errors.endBeforeStart'));
      if (values.rule_type === 'fixed') {
        if (!values.fixed_amount.trim())
          issue(['fixed_amount'], t('payroll.rules.errors.fixedRequired'));
        return;
      }
      if (!values.base_kind) issue(['base_kind'], t('payroll.rules.errors.baseRequired'));
      else if (earning && values.base_kind !== 'base_salary')
        issue(['base_kind'], t('payroll.rules.errors.earningBase'));
      if (values.rule_type === 'rate') {
        if (parsePercentBasisPoints(values.rate) === null)
          issue(['rate'], t('payroll.rules.errors.rate'));
        return;
      }
      if (earning) issue(['rule_type'], t('payroll.rules.errors.progressiveEarning'));
      if (values.brackets.length === 0) issue(['brackets'], t('payroll.rules.errors.noBracket'));
      let previous = 0;
      values.brackets.forEach((bracket, index) => {
        if (parsePercentBasisPoints(bracket.rate) === null)
          issue(['brackets', index, 'rate'], t('payroll.rules.errors.rate'));
        if (index === values.brackets.length - 1) return; // dernière tranche : sans limite
        const cents = parseCents(bracket.up_to);
        if (cents === null || cents <= 0) {
          issue(['brackets', index, 'up_to'], t('payroll.rules.errors.upTo'));
          return;
        }
        if (cents <= previous)
          issue(['brackets', index, 'up_to'], t('payroll.rules.errors.increasing'));
        previous = cents;
      });
    });
}

function toFormValues(rule: PayrollRule | undefined): RuleFormValues {
  return {
    code: rule?.code ?? '',
    label: rule?.label ?? '',
    item_type: rule?.item_type ?? 'deduction',
    rule_type: rule?.rule_type ?? 'rate',
    base_kind: rule?.base_kind ?? 'gross',
    rate: rateToPercent(rule?.rate),
    fixed_amount: amountToText(rule?.fixed_amount),
    base_cap: amountToText(rule?.base_cap),
    rounding_step: amountToText(rule?.rounding_step),
    brackets: rule?.brackets?.length
      ? rule.brackets.map((bracket) => ({
          up_to: amountToText(bracket.up_to),
          rate: rateToPercent(bracket.rate),
        }))
      : [
          { up_to: '', rate: '0' },
          { up_to: '', rate: '' },
        ],
    family_reduction: rule && rule.family_reduction > 0 ? amountToText(rule.family_reduction) : '',
    minimum_amount: amountToText(rule?.minimum_amount),
    reduces_taxable_income: rule?.reduces_taxable_income ?? false,
    position: String(rule?.position ?? 100),
    effective_from: rule?.effective_from ?? `${toCompanyIsoDate().slice(0, 4)}-01-01`,
    effective_to: rule?.effective_to ?? '',
    is_active: rule?.is_active ?? true,
  };
}

/** Corps envoyé : les champs sans objet pour le type choisi sont remis à vide (comme le serveur). */
function toBody(values: RuleFormValues): CreateRuleInput {
  const fixed = values.rule_type === 'fixed';
  const progressive = values.rule_type === 'progressive';
  const earning = values.item_type === 'earning';
  return {
    code: values.code.trim().toUpperCase(),
    label: values.label.trim(),
    item_type: values.item_type,
    rule_type: values.rule_type,
    base_kind: fixed || !values.base_kind ? null : values.base_kind,
    rate: values.rule_type === 'rate' ? percentToRate(values.rate) : null,
    fixed_amount: fixed ? toAmount(values.fixed_amount) : null,
    base_cap: fixed ? null : toAmount(values.base_cap),
    rounding_step: fixed ? null : toAmount(values.rounding_step),
    brackets: progressive
      ? values.brackets.map((bracket, index) => ({
          up_to: index === values.brackets.length - 1 ? null : toAmount(bracket.up_to),
          rate: percentToRate(bracket.rate) ?? 0,
        }))
      : null,
    family_reduction: progressive ? (toAmount(values.family_reduction) ?? 0) : 0,
    minimum_amount: fixed ? null : toAmount(values.minimum_amount),
    reduces_taxable_income: earning ? false : values.reduces_taxable_income,
    position: Number(values.position),
    effective_from: values.effective_from,
    effective_to: values.effective_to || null,
    is_active: values.is_active,
  };
}

function RuleForm({ rule, onClose }: { rule?: PayrollRule; onClose: () => void }) {
  const { t } = useTranslation();
  const save = useSaveRule();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = useMemo(() => ruleSchema(t), [t]);
  const form = useForm<RuleFormValues>({
    resolver: zodResolver(schema),
    defaultValues: toFormValues(rule),
  });
  const { errors, isSubmitting } = form.formState;
  const itemType = useWatch({ control: form.control, name: 'item_type' });
  const ruleType = useWatch({ control: form.control, name: 'rule_type' });
  const earning = itemType === 'earning';
  const fixed = ruleType === 'fixed';
  const progressive = ruleType === 'progressive';

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync({ id: rule?.id, body: toBody(values) });
      toast.success(rule ? t('payroll.rules.saved') : t('payroll.rules.created'));
      onClose();
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  const selectField = <K extends 'item_type' | 'rule_type' | 'base_kind'>(
    name: K,
    label: string,
    options: readonly string[],
    labelFor: (value: string) => string,
    disabledFor?: (value: string) => boolean,
  ) => (
    <Controller
      control={form.control}
      name={name}
      render={({ field }) => (
        <Field label={label} error={errors[name]?.message} required>
          {(control) => (
            <Select
              value={field.value}
              onValueChange={(value) => {
                field.onChange(value);
                if (name === 'item_type' && value === 'earning') {
                  form.setValue('base_kind', 'base_salary');
                  if (form.getValues('rule_type') === 'progressive')
                    form.setValue('rule_type', 'rate');
                }
              }}
            >
              <SelectTrigger {...control} className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {options.map((option) => (
                  <SelectItem key={option} value={option} disabled={disabledFor?.(option)}>
                    {labelFor(option)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}
        </Field>
      )}
    />
  );

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {rule
            ? t('payroll.rules.editTitle', { label: rule.label })
            : t('payroll.rules.createTitle')}
        </DialogTitle>
        <DialogDescription>{t('payroll.rules.formDescription')}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-[10rem_1fr]">
        <Field label={t('payroll.rules.fields.code')} error={errors.code?.message} required>
          {(control) => <Input {...control} className="uppercase" {...form.register('code')} />}
        </Field>
        <Field label={t('payroll.rules.fields.label')} error={errors.label?.message} required>
          {(control) => <Input {...control} {...form.register('label')} />}
        </Field>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        {selectField('item_type', t('payroll.rules.fields.itemType'), ITEM_TYPES, (value) =>
          t(`payroll.itemTypes.${value as ItemType}` as const),
        )}
        {selectField(
          'rule_type',
          t('payroll.rules.fields.ruleType'),
          RULE_TYPES,
          (value) => t(`payroll.rules.types.${value as RuleType}` as const),
          (value) => earning && value === 'progressive',
        )}
        {fixed
          ? null
          : selectField(
              'base_kind',
              t('payroll.rules.fields.base'),
              RULE_BASES,
              (value) => t(`payroll.rules.bases.${value as RuleBase}` as const),
              (value) => earning && value !== 'base_salary',
            )}
      </div>

      {fixed ? (
        <AmountInput
          control={form.control}
          name="fixed_amount"
          label={t('payroll.rules.fields.fixedAmount')}
          error={errors.fixed_amount?.message}
          required
        />
      ) : (
        <div className="grid gap-4 sm:grid-cols-3">
          {ruleType === 'rate' ? (
            <Field label={t('payroll.rules.fields.rate')} error={errors.rate?.message} required>
              {(control) => <PercentInput {...control} {...form.register('rate')} />}
            </Field>
          ) : null}
          <AmountInput
            control={form.control}
            name="base_cap"
            label={t('payroll.rules.fields.baseCap')}
            description={t('payroll.rules.fields.baseCapHint')}
            error={errors.base_cap?.message}
          />
          <AmountInput
            control={form.control}
            name="rounding_step"
            label={t('payroll.rules.fields.rounding')}
            description={t('payroll.rules.fields.roundingHint')}
            error={errors.rounding_step?.message}
          />
          <AmountInput
            control={form.control}
            name="minimum_amount"
            label={t('payroll.rules.fields.minimum')}
            description={t('payroll.rules.fields.minimumHint')}
            error={errors.minimum_amount?.message}
          />
        </div>
      )}

      {progressive ? (
        <BracketsEditor control={form.control} register={form.register} errors={errors} />
      ) : null}

      <div className="grid gap-4 sm:grid-cols-3">
        <Controller
          control={form.control}
          name="effective_from"
          render={({ field }) => (
            <Field
              label={t('payroll.rules.fields.from')}
              error={errors.effective_from?.message}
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
          name="effective_to"
          render={({ field }) => (
            <Field
              label={t('payroll.rules.fields.to')}
              description={t('payroll.rules.fields.toHint')}
              error={errors.effective_to?.message}
            >
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Field
          label={t('payroll.rules.fields.position')}
          description={t('payroll.rules.fields.positionHint')}
          error={errors.position?.message}
          required
        >
          {(control) => <Input {...control} inputMode="numeric" {...form.register('position')} />}
        </Field>
      </div>

      <div className="flex flex-wrap gap-x-6 gap-y-2">
        {earning ? null : (
          <CheckboxField
            control={form.control}
            name="reduces_taxable_income"
            label={t('payroll.rules.fields.reduces')}
          />
        )}
        <CheckboxField
          control={form.control}
          name="is_active"
          label={t('payroll.rules.fields.active')}
        />
      </div>
      {errors.rule_type?.message ? (
        <p className="text-xs text-destructive">{errors.rule_type.message}</p>
      ) : null}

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

function PercentInput(props: React.ComponentProps<typeof Input>) {
  return (
    <div className="relative">
      <Input inputMode="decimal" className="pr-8" {...props} />
      <span
        aria-hidden
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-sm text-muted-foreground"
      >
        %
      </span>
    </div>
  );
}

type AmountName =
  'fixed_amount' | 'base_cap' | 'rounding_step' | 'minimum_amount' | 'family_reduction';

function AmountInput({
  control,
  name,
  label,
  description,
  error,
  required,
}: {
  control: Control<RuleFormValues>;
  name: AmountName;
  label: string;
  description?: string;
  error?: string;
  required?: boolean;
}) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <Field label={label} description={description} error={error} required={required}>
          {(props) => <MoneyField {...props} value={field.value} onChange={field.onChange} />}
        </Field>
      )}
    />
  );
}

function CheckboxField({
  control,
  name,
  label,
}: {
  control: Control<RuleFormValues>;
  name: 'reduces_taxable_income' | 'is_active';
  label: string;
}) {
  const id = `rule-${name}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="flex items-center gap-2">
          <Checkbox
            id={id}
            checked={field.value}
            onCheckedChange={(checked) => field.onChange(checked === true)}
          />
          <Label htmlFor={id} className="font-normal">
            {label}
          </Label>
        </div>
      )}
    />
  );
}

/**
 * Barème progressif : chaque tranche taxe la part de la base comprise entre le plafond de la
 * tranche précédente et le sien ; la dernière est sans limite. Simulation en direct.
 */
function BracketsEditor({
  control,
  register,
  errors,
}: {
  control: Control<RuleFormValues>;
  register: UseFormRegister<RuleFormValues>;
  errors: FieldErrors<RuleFormValues>;
}) {
  const { t } = useTranslation();
  const brackets = useFieldArray({ control, name: 'brackets' });
  const values = useWatch({ control, name: 'brackets' });
  const last = brackets.fields.length - 1;
  const previousCap = (index: number) => {
    for (let i = index - 1; i >= 0; i--) {
      const cents = parseCents(values?.[i]?.up_to ?? '');
      if (cents !== null) return cents / 100;
    }
    return 0;
  };

  return (
    <fieldset className="space-y-3 rounded-lg border border-border p-4">
      <legend className="px-1 text-sm font-medium">{t('payroll.rules.brackets.title')}</legend>
      <p className="text-xs text-muted-foreground">{t('payroll.rules.brackets.hint')}</p>
      {typeof errors.brackets?.message === 'string' ? (
        <p className="text-xs text-destructive">{errors.brackets.message}</p>
      ) : null}
      <ol className="space-y-2">
        {brackets.fields.map((bracket, index) => {
          const bracketErrors = errors.brackets?.[index];
          const from = formatMoney(previousCap(index));
          return (
            <li
              key={bracket.id}
              className="grid items-start gap-2 sm:grid-cols-[1fr_10rem_8rem_auto]"
            >
              <span className="pt-2 text-sm text-muted-foreground">
                {index === last
                  ? t('payroll.rules.brackets.beyond', { from })
                  : t('payroll.rules.brackets.range', { index: index + 1, from })}
              </span>
              {index === last ? (
                <span className="pt-2 text-sm text-muted-foreground">
                  {t('payroll.rules.brackets.noLimit')}
                </span>
              ) : (
                <Controller
                  control={control}
                  name={`brackets.${index}.up_to`}
                  render={({ field }) => (
                    <div>
                      <MoneyField
                        aria-label={t('payroll.rules.brackets.upTo', { index: index + 1 })}
                        aria-invalid={bracketErrors?.up_to ? true : undefined}
                        value={field.value}
                        onChange={field.onChange}
                      />
                      {bracketErrors?.up_to ? (
                        <p className="mt-1 text-xs text-destructive">
                          {bracketErrors.up_to.message}
                        </p>
                      ) : null}
                    </div>
                  )}
                />
              )}
              <div>
                <PercentInput
                  aria-label={t('payroll.rules.brackets.rate', { index: index + 1 })}
                  aria-invalid={bracketErrors?.rate ? true : undefined}
                  {...register(`brackets.${index}.rate`)}
                />
                {bracketErrors?.rate ? (
                  <p className="mt-1 text-xs text-destructive">{bracketErrors.rate.message}</p>
                ) : null}
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon"
                disabled={brackets.fields.length <= 1}
                aria-label={t('payroll.rules.brackets.remove', { index: index + 1 })}
                onClick={() => brackets.remove(index)}
              >
                <Trash2 />
              </Button>
            </li>
          );
        })}
      </ol>
      <div className="flex flex-wrap items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="sm"
          disabled={brackets.fields.length >= 30}
          onClick={() => brackets.insert(Math.max(0, last), { up_to: '', rate: '' })}
        >
          <Plus />
          {t('payroll.rules.brackets.add')}
        </Button>
      </div>
      <AmountInput
        control={control}
        name="family_reduction"
        label={t('payroll.rules.fields.family')}
        description={t('payroll.rules.fields.familyHint')}
        error={errors.family_reduction?.message}
      />
      <BracketSimulation control={control} />
    </fieldset>
  );
}

function BracketSimulation({ control }: { control: Control<RuleFormValues> }) {
  const { t } = useTranslation();
  const [base, setBase] = useState('1000000');
  const [dependents, setDependents] = useState('0');
  const values = useWatch({ control });
  const brackets = (values.brackets ?? []).map((bracket, index, all) => ({
    upToCents: index === all.length - 1 ? null : parseCents(bracket?.up_to ?? ''),
    basisPoints: parsePercentBasisPoints(bracket?.rate ?? '') ?? 0,
  }));
  const incomplete = brackets.some(
    (bracket, index) => index < brackets.length - 1 && bracket.upToCents === null,
  );
  const baseCents = parseCents(base);
  const optional = (value: string | undefined) => (value?.trim() ? parseCents(value) : null);
  const result =
    baseCents === null || incomplete
      ? null
      : previewProgressive({
          baseCents,
          brackets,
          baseCapCents: optional(values.base_cap),
          roundingStepCents: optional(values.rounding_step),
          familyReductionCents: optional(values.family_reduction) ?? 0,
          dependents: Number(dependents) || 0,
          minimumCents: optional(values.minimum_amount),
        });
  const money = (cents: number) => formatMoney(cents / 100);

  return (
    <div className="space-y-2 rounded-md bg-muted/40 p-3">
      <p className="text-sm font-medium">{t('payroll.rules.simulation.title')}</p>
      <div className="grid gap-2 sm:grid-cols-[12rem_8rem]">
        <MoneyField
          aria-label={t('payroll.rules.simulation.base')}
          value={base}
          onChange={setBase}
        />
        <Input
          aria-label={t('payroll.rules.simulation.dependents')}
          inputMode="numeric"
          value={dependents}
          onChange={(event) => setDependents(event.target.value)}
          placeholder={t('payroll.rules.simulation.dependents')}
        />
      </div>
      {result === null ? (
        <p className="text-xs text-muted-foreground">{t('payroll.rules.simulation.incomplete')}</p>
      ) : (
        <table className="w-full text-xs">
          <caption className="sr-only">{t('payroll.rules.simulation.title')}</caption>
          <tbody>
            {result.shares.map((share, index) => (
              <tr key={index} className="border-t border-border/60">
                <th scope="row" className="py-1 pr-2 text-left font-normal text-muted-foreground">
                  {share.toCents === null
                    ? t('payroll.rules.brackets.beyond', { from: money(share.fromCents) })
                    : t('payroll.rules.simulation.slice', {
                        from: money(share.fromCents),
                        to: money(share.toCents),
                      })}
                  {' · '}
                  {formatPercent(share.basisPoints / 10_000)}
                </th>
                <td className="py-1 pr-2 text-right tabular-nums text-muted-foreground">
                  {money(share.taxedCents)}
                </td>
                <td className="py-1 text-right tabular-nums">{money(share.amountCents)}</td>
              </tr>
            ))}
            {result.reductionCents > 0 ? (
              <tr className="border-t border-border/60">
                <th
                  scope="row"
                  colSpan={2}
                  className="py-1 text-left font-normal text-muted-foreground"
                >
                  {t('payroll.rules.simulation.reduction')}
                </th>
                <td className="py-1 text-right tabular-nums">− {money(result.reductionCents)}</td>
              </tr>
            ) : null}
            <tr className="border-t border-border font-semibold">
              <th scope="row" colSpan={2} className="py-1 text-left">
                {t('payroll.rules.simulation.total', { base: money(result.baseCents) })}
              </th>
              <td className="py-1 text-right tabular-nums">{money(result.totalCents)}</td>
            </tr>
          </tbody>
        </table>
      )}
    </div>
  );
}
