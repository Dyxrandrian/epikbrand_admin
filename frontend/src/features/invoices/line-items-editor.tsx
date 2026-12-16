import {
  Controller,
  useFieldArray,
  type Control,
  type FieldErrors,
  type UseFormRegister,
} from 'react-hook-form';
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { MoneyField } from '@/components/forms/money-field';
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
import { formatMoney } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { DiscountKind, DocumentPreview, LineDraft } from './invoice-math';

export interface LineFormValue extends LineDraft {
  description: string;
  unit: string;
}

/** Valeurs de formulaire qui contiennent des lignes (document, avoir partiel). */
export interface WithLines {
  items: LineFormValue[];
}

export const DISCOUNT_KINDS: readonly DiscountKind[] = ['none', 'percent', 'amount'];

export function emptyLine(vatPercent: string): LineFormValue {
  return {
    description: '',
    quantity: '1',
    unit: '',
    unit_price: '',
    vat_percent: vatPercent,
    discount_type: 'none',
    discount_value: '',
  };
}

/**
 * Lignes d'un document : désignation, quantité, unité, prix unitaire HT, TVA et remise propres à
 * chaque ligne, total HT de la ligne en aperçu (centimes exacts, R26).
 */
export function LineItemsEditor({
  control,
  register,
  errors,
  currency,
  preview,
  defaultVatPercent,
}: {
  control: Control<WithLines>;
  register: UseFormRegister<WithLines>;
  errors: FieldErrors<WithLines>;
  currency: string;
  preview: DocumentPreview;
  defaultVatPercent: string;
}) {
  const { t } = useTranslation();
  const { fields, append, remove, move } = useFieldArray({ control, name: 'items' });
  const money = (cents: number | null | undefined) =>
    cents === null || cents === undefined ? '—' : formatMoney(cents / 100, currency);

  return (
    <div className="space-y-3">
      {fields.length === 0 ? (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          {t('invoices.lines.empty')}
        </p>
      ) : (
        <ol className="space-y-3">
          {fields.map((field, index) => {
            const lineErrors = errors.items?.[index];
            const linePreview = preview.lines[index];
            const label = t('invoices.lines.lineLabel', { number: index + 1 });
            return (
              <li
                key={field.id}
                aria-label={label}
                className="grid gap-3 rounded-lg border border-border bg-card p-3 md:grid-cols-12"
              >
                <div className="space-y-1 md:col-span-12">
                  <label
                    className="text-xs text-muted-foreground"
                    htmlFor={`${field.id}-description`}
                  >
                    {t('invoices.lines.description')}
                  </label>
                  <Textarea
                    id={`${field.id}-description`}
                    rows={1}
                    className="min-h-9"
                    aria-invalid={lineErrors?.description ? true : undefined}
                    {...register(`items.${index}.description`)}
                  />
                  {lineErrors?.description?.message ? (
                    <p className="text-xs text-destructive">{lineErrors.description.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-muted-foreground" htmlFor={`${field.id}-quantity`}>
                    {t('invoices.lines.quantity')}
                  </label>
                  <Input
                    id={`${field.id}-quantity`}
                    inputMode="decimal"
                    className="text-right tabular-nums"
                    aria-invalid={lineErrors?.quantity ? true : undefined}
                    {...register(`items.${index}.quantity`)}
                  />
                  {lineErrors?.quantity?.message ? (
                    <p className="text-xs text-destructive">{lineErrors.quantity.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-muted-foreground" htmlFor={`${field.id}-unit`}>
                    {t('invoices.lines.unit')}
                  </label>
                  <Input
                    id={`${field.id}-unit`}
                    maxLength={20}
                    placeholder={t('invoices.lines.unitPlaceholder')}
                    {...register(`items.${index}.unit`)}
                  />
                </div>
                <div className="space-y-1 md:col-span-3">
                  <label className="text-xs text-muted-foreground" htmlFor={`${field.id}-price`}>
                    {t('invoices.lines.unitPrice')}
                  </label>
                  <Controller
                    control={control}
                    name={`items.${index}.unit_price`}
                    render={({ field: price }) => (
                      <MoneyField
                        id={`${field.id}-price`}
                        currency={currency}
                        value={price.value}
                        onChange={price.onChange}
                        onBlur={price.onBlur}
                        aria-invalid={lineErrors?.unit_price ? true : undefined}
                      />
                    )}
                  />
                  {lineErrors?.unit_price?.message ? (
                    <p className="text-xs text-destructive">{lineErrors.unit_price.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1 md:col-span-2">
                  <label className="text-xs text-muted-foreground" htmlFor={`${field.id}-vat`}>
                    {t('invoices.lines.vat')}
                  </label>
                  <div className="relative">
                    <Input
                      id={`${field.id}-vat`}
                      inputMode="decimal"
                      className="pr-7 text-right tabular-nums"
                      aria-invalid={lineErrors?.vat_percent ? true : undefined}
                      {...register(`items.${index}.vat_percent`)}
                    />
                    <span
                      aria-hidden
                      className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-muted-foreground"
                    >
                      %
                    </span>
                  </div>
                  {lineErrors?.vat_percent?.message ? (
                    <p className="text-xs text-destructive">{lineErrors.vat_percent.message}</p>
                  ) : null}
                </div>
                <div className="space-y-1 md:col-span-3">
                  <span className="text-xs text-muted-foreground" id={`${field.id}-discount`}>
                    {t('invoices.lines.discount')}
                  </span>
                  <Controller
                    control={control}
                    name={`items.${index}.discount_type`}
                    render={({ field: kind }) => (
                      <div className="flex gap-1.5">
                        <Select
                          value={kind.value}
                          onValueChange={(value) =>
                            kind.onChange(DISCOUNT_KINDS.find((item) => item === value) ?? 'none')
                          }
                        >
                          <SelectTrigger
                            aria-labelledby={`${field.id}-discount`}
                            className="w-24 shrink-0"
                          >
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
                        {kind.value === 'none' ? null : (
                          <Input
                            inputMode="decimal"
                            aria-label={t('invoices.lines.discountValue', { number: index + 1 })}
                            className="text-right tabular-nums"
                            aria-invalid={lineErrors?.discount_value ? true : undefined}
                            {...register(`items.${index}.discount_value`)}
                          />
                        )}
                      </div>
                    )}
                  />
                  {lineErrors?.discount_value?.message ? (
                    <p className="text-xs text-destructive">{lineErrors.discount_value.message}</p>
                  ) : linePreview?.discountTooHigh ? (
                    <p className="text-xs text-destructive">
                      {t('invoices.lines.discountTooHigh')}
                    </p>
                  ) : null}
                </div>
                <div className="flex items-end justify-between gap-2 md:col-span-12">
                  <div className="flex gap-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('invoices.lines.moveUp', { number: index + 1 })}
                      disabled={index === 0}
                      onClick={() => move(index, index - 1)}
                    >
                      <ArrowUp />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('invoices.lines.moveDown', { number: index + 1 })}
                      disabled={index === fields.length - 1}
                      onClick={() => move(index, index + 1)}
                    >
                      <ArrowDown />
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon-sm"
                      aria-label={t('invoices.lines.remove', { number: index + 1 })}
                      onClick={() => remove(index)}
                    >
                      <Trash2 />
                    </Button>
                  </div>
                  <p className="text-sm">
                    <span className="text-muted-foreground">{t('invoices.lines.lineTotal')} </span>
                    <span
                      className={cn(
                        'font-medium tabular-nums',
                        linePreview?.total === null && 'text-muted-foreground',
                      )}
                    >
                      {money(linePreview?.total)}
                    </span>
                    {linePreview?.discount ? (
                      <span className="ml-2 text-xs text-muted-foreground">
                        {t('invoices.lines.afterDiscount', { amount: money(linePreview.discount) })}
                      </span>
                    ) : null}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>
      )}
      <Button type="button" variant="outline" onClick={() => append(emptyLine(defaultVatPercent))}>
        <Plus />
        {t('invoices.lines.add')}
      </Button>
      {errors.items?.root?.message || errors.items?.message ? (
        <p className="text-sm text-destructive">
          {errors.items.root?.message ?? errors.items.message}
        </p>
      ) : null}
    </div>
  );
}

/** Récapitulatif des totaux en aperçu : sous-total, remise, HT, TVA par taux, TTC. */
export function TotalsPreview({
  preview,
  currency,
}: {
  preview: DocumentPreview;
  currency: string;
}) {
  const { t } = useTranslation();
  const money = (cents: number) => formatMoney(cents / 100, currency);
  return (
    <div className="space-y-2">
      <dl className="space-y-1 text-sm">
        <Row label={t('invoices.totalsBox.subtotal')} value={money(preview.subtotal)} />
        {preview.discount > 0 ? (
          <Row label={t('invoices.totalsBox.discount')} value={`− ${money(preview.discount)}`} />
        ) : null}
        <Row label={t('invoices.totalsBox.totalHt')} value={money(preview.totalHt)} />
        {preview.vat.map((group) => (
          <Row
            key={group.rate}
            label={t('invoices.totalsBox.vatAt', {
              rate: formatRate(group.rate),
              base: money(group.base),
            })}
            value={money(group.vat)}
            muted
          />
        ))}
        <div className="flex items-baseline justify-between border-t border-border pt-2 text-base font-semibold">
          <dt>{t('invoices.totalsBox.totalTtc')}</dt>
          <dd className="tabular-nums">{money(preview.totalTtc)}</dd>
        </div>
      </dl>
      {preview.incomplete ? (
        <p className="text-xs text-warning">{t('invoices.totalsBox.incomplete')}</p>
      ) : null}
      {preview.globalDiscountTooHigh ? (
        <p className="text-xs text-destructive">{t('invoices.totalsBox.discountTooHigh')}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">{t('invoices.totalsBox.previewNote')}</p>
    </div>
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

function formatRate(rate: number): string {
  return `${Math.round(rate * 10_000) / 100} %`;
}
