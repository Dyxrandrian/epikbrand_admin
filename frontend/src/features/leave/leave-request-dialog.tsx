import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from '@tanstack/react-router';
import { AlertTriangle } from 'lucide-react';
import { Controller, useForm, useWatch, type Control } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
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
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatNumber, toCompanyIsoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import {
  useCreateLeaveRequest,
  useLeaveBalances,
  useLeaveTypes,
  type LeaveBalanceLine,
} from './leave-api';
import { previewSpan, type SpanPreview } from './leave-math';

/** Refus métier du serveur, affiché en clair au-dessus des boutons (avec ses chiffres). */
interface Refusal {
  code: 'LEAVE_OVERLAP' | 'INSUFFICIENT_LEAVE_BALANCE' | 'NO_WORKING_DAYS';
  message: string;
  meta: Readonly<Record<string, unknown>>;
}
const REFUSAL_CODES = ['LEAVE_OVERLAP', 'INSUFFICIENT_LEAVE_BALANCE', 'NO_WORKING_DAYS'] as const;

interface LeaveFormValues {
  leave_type_id: string;
  start_date: string;
  end_date: string;
  start_half_day: boolean;
  end_half_day: boolean;
  reason: string;
}

export function LeaveRequestDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? <LeaveRequestForm onClose={() => onOpenChange(false)} /> : null}
      </DialogContent>
    </Dialog>
  );
}

const days = (value: number) => formatNumber(value, { maximumFractionDigits: 1 });

function LeaveRequestForm({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const types = useLeaveTypes();
  const create = useCreateLeaveRequest();
  const [formError, setFormError] = useState<string | null>(null);
  const [refusal, setRefusal] = useState<Refusal | null>(null);
  const today = toCompanyIsoDate();

  const schema = z
    .object({
      leave_type_id: z.string().min(1, t('forms.required')),
      start_date: z.string().min(1, t('forms.required')),
      end_date: z.string().min(1, t('forms.required')),
      start_half_day: z.boolean(),
      end_half_day: z.boolean(),
      reason: z.string().max(2000, t('leave.form.reasonTooLong')),
    })
    .superRefine((values, ctx) => {
      const { problem, days: count } = previewSpan(values);
      if (problem === 'end_before_start')
        ctx.addIssue({
          code: 'custom',
          path: ['end_date'],
          message: t('leave.form.endBeforeStart'),
        });
      else if (problem === 'too_long')
        ctx.addIssue({ code: 'custom', path: ['end_date'], message: t('leave.form.tooLong') });
      else if (problem === 'same_day_halves')
        ctx.addIssue({
          code: 'custom',
          path: ['end_half_day'],
          message: t('leave.form.sameDayHalves'),
        });
      else if (problem === null && count === 0)
        ctx.addIssue({
          code: 'custom',
          path: ['start_date'],
          message: t('leave.form.noWorkingDay'),
        });
    });
  type Values = LeaveFormValues;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      leave_type_id: '',
      start_date: today,
      end_date: today,
      start_half_day: false,
      end_half_day: false,
      reason: '',
    },
  });
  const { errors, isSubmitting } = form.formState;
  const watched = useWatch({ control: form.control });
  const values: Values = { ...form.getValues(), ...watched };
  const preview = previewSpan(values);
  const sameDay = values.start_date === values.end_date;

  const onSubmit = form.handleSubmit(async (input) => {
    setFormError(null);
    setRefusal(null);
    try {
      const created = await create.mutateAsync({
        leave_type_id: input.leave_type_id,
        start_date: input.start_date,
        end_date: input.end_date,
        start_half_day: input.start_half_day,
        end_half_day: input.end_half_day,
        reason: input.reason.trim() || null,
      });
      toast.success(t('leave.form.created', { count: created.days_count }));
      onClose();
      void navigate({ to: '/leave/$requestId', params: { requestId: created.id } });
    } catch (error) {
      const code = isApiError(error)
        ? REFUSAL_CODES.find((item) => item === error.code)
        : undefined;
      if (isApiError(error) && code) {
        setRefusal({ code, message: error.message, meta: error.meta });
        return;
      }
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  // Toute modification rend caduc le refus affiché.
  const clearRefusal = () => {
    if (refusal) setRefusal(null);
  };

  return (
    <form onSubmit={onSubmit} onChange={clearRefusal} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('leave.form.title')}</DialogTitle>
        <DialogDescription>{t('leave.form.description')}</DialogDescription>
      </DialogHeader>

      <Controller
        control={form.control}
        name="leave_type_id"
        render={({ field }) => (
          <Field label={t('leave.fields.type')} error={errors.leave_type_id?.message} required>
            {(control) => (
              <Select
                value={field.value}
                onValueChange={(value) => {
                  field.onChange(value);
                  clearRefusal();
                }}
              >
                <SelectTrigger {...control} className="w-full">
                  <SelectValue placeholder={t('leave.form.chooseType')} />
                </SelectTrigger>
                <SelectContent>
                  {(types.data ?? []).map((type) => (
                    <SelectItem key={type.id} value={type.id ?? ''}>
                      {type.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-2">
          <Controller
            control={form.control}
            name="start_date"
            render={({ field }) => (
              <Field label={t('leave.fields.start')} error={errors.start_date?.message} required>
                {(control) => (
                  <DateField
                    {...control}
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      // Garder une période cohérente quand on avance le début.
                      if (value && value > form.getValues('end_date'))
                        form.setValue('end_date', value);
                      clearRefusal();
                    }}
                  />
                )}
              </Field>
            )}
          />
          <HalfDayCheckbox
            control={form.control}
            name="start_half_day"
            label={t('leave.form.startAfternoon')}
            onToggle={clearRefusal}
          />
        </div>
        <div className="space-y-2">
          <Controller
            control={form.control}
            name="end_date"
            render={({ field }) => (
              <Field label={t('leave.fields.end')} error={errors.end_date?.message} required>
                {(control) => (
                  <DateField
                    {...control}
                    min={values.start_date || undefined}
                    value={field.value}
                    onChange={(value) => {
                      field.onChange(value);
                      clearRefusal();
                    }}
                  />
                )}
              </Field>
            )}
          />
          <HalfDayCheckbox
            control={form.control}
            name="end_half_day"
            label={sameDay ? t('leave.form.morningOnly') : t('leave.form.endMorning')}
            onToggle={clearRefusal}
            error={errors.end_half_day?.message}
          />
        </div>
      </div>

      <SpanSummary
        preview={preview}
        typeId={values.leave_type_id}
        startYear={Number(values.start_date?.slice(0, 4)) || undefined}
      />

      <Controller
        control={form.control}
        name="reason"
        render={({ field }) => (
          <Field label={t('leave.fields.reason')} error={errors.reason?.message}>
            {(control) => <Textarea {...control} rows={2} {...field} />}
          </Field>
        )}
      />

      {refusal ? <RefusalAlert refusal={refusal} onNavigate={onClose} /> : null}
      <FormError message={formError} />

      <DialogFooter>
        <Button type="button" variant="outline" disabled={isSubmitting} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('leave.form.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

function HalfDayCheckbox({
  control,
  name,
  label,
  onToggle,
  error,
}: {
  control: Control<LeaveFormValues>;
  name: 'start_half_day' | 'end_half_day';
  label: string;
  onToggle: () => void;
  error?: string;
}) {
  const id = `leave-${name}`;
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <div className="space-y-1">
          <div className="flex items-center gap-2">
            <Checkbox
              id={id}
              checked={Boolean(field.value)}
              aria-invalid={error ? true : undefined}
              onCheckedChange={(checked) => {
                field.onChange(checked === true);
                onToggle();
              }}
            />
            <Label htmlFor={id} className="text-sm font-normal">
              {label}
            </Label>
          </div>
          {error ? <p className="text-xs text-destructive">{error}</p> : null}
        </div>
      )}
    />
  );
}

/** Jours décomptés et solde restant après la demande, année par année. */
function SpanSummary({
  preview,
  typeId,
  startYear,
}: {
  preview: SpanPreview;
  typeId: string;
  startYear: number | undefined;
}) {
  const { t } = useTranslation();
  const years = preview.byYear.map((item) => item.year);
  const firstYear = years[0] ?? startYear ?? Number(toCompanyIsoDate().slice(0, 4));
  const secondYear = years[1];
  const first = useLeaveBalances(firstYear);
  const second = useLeaveBalances(secondYear ?? firstYear, undefined, secondYear !== undefined);

  if (preview.problem) return null;
  const lineFor = (year: number): LeaveBalanceLine | undefined => {
    const source = year === firstYear ? first.data : second.data;
    return source?.balances.find((line) => line.leave_type.id === typeId);
  };

  return (
    <div className="space-y-1.5 rounded-md border border-border bg-muted/40 px-3 py-2 text-sm">
      <p className="font-medium">
        {t('leave.form.counted', { count: preview.days, days: days(preview.days) })}
      </p>
      {typeId
        ? preview.byYear.map(({ year, days: requested }) => {
            const line = lineFor(year);
            if (!line) return null;
            if (!line.has_quota || line.remaining_days === null)
              return (
                <p key={year} className="text-muted-foreground">
                  {t('leave.form.noQuota', { type: line.leave_type.name })}
                </p>
              );
            const after = line.remaining_days - requested;
            return (
              <p
                key={year}
                className={cn(after < 0 ? 'font-medium text-destructive' : 'text-muted-foreground')}
              >
                {after < 0
                  ? t('leave.form.balanceShort', {
                      year,
                      available: days(line.remaining_days),
                      requested: days(requested),
                    })
                  : t('leave.form.balanceAfter', {
                      year,
                      available: days(line.remaining_days),
                      after: days(after),
                    })}
              </p>
            );
          })
        : null}
    </div>
  );
}

function RefusalAlert({ refusal, onNavigate }: { refusal: Refusal; onNavigate: () => void }) {
  const { t } = useTranslation();
  const conflictId =
    typeof refusal.meta.conflicting_request_id === 'string'
      ? refusal.meta.conflicting_request_id
      : undefined;
  const meta = refusal.meta;
  const num = (key: string) => (typeof meta[key] === 'number' ? (meta[key] as number) : undefined);
  const available = num('available_days');
  const requested = num('requested_days');
  const title =
    refusal.code === 'LEAVE_OVERLAP'
      ? t('leave.refusal.overlap')
      : refusal.code === 'INSUFFICIENT_LEAVE_BALANCE'
        ? t('leave.refusal.balance')
        : t('leave.refusal.noWorkingDays');

  return (
    <div
      role="alert"
      className="flex gap-3 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2.5 text-sm"
    >
      <AlertTriangle className="mt-0.5 size-4 shrink-0 text-destructive" aria-hidden />
      <div className="space-y-1">
        <p className="font-semibold text-destructive">{title}</p>
        <p>{refusal.message}</p>
        {refusal.code === 'INSUFFICIENT_LEAVE_BALANCE' &&
        available !== undefined &&
        requested !== undefined ? (
          <p className="text-muted-foreground">
            {t('leave.refusal.balanceFigures', {
              requested: days(requested),
              available: days(available),
              year: num('year') ?? '',
            })}
          </p>
        ) : null}
        {conflictId ? (
          <Link
            to="/leave/$requestId"
            params={{ requestId: conflictId }}
            onClick={onNavigate}
            className="font-medium underline underline-offset-2"
          >
            {t('leave.refusal.seeConflict')}
          </Link>
        ) : null}
      </div>
    </div>
  );
}
