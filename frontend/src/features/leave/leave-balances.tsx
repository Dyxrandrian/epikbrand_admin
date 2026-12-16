import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { ChevronLeft, ChevronRight, Pencil } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { UserPicker } from '@/components/pickers/pickers';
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
import { useCan } from '@/features/auth';
import { toCompanyIsoDate } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useLeaveBalances, useSetLeaveBalance, type LeaveBalanceLine } from './leave-api';
import { formatDays } from './request-ui';

/**
 * Soldes de l'année : quota, jours pris, en attente (déjà réservés) et restants.
 * L'administrateur fixe le quota d'une personne pour un type qui en a un.
 */
export function LeaveBalancesView({
  year,
  userId,
  onChange,
}: {
  year: number | undefined;
  userId: string | undefined;
  onChange: (patch: { year?: number; user_id?: string }) => void;
}) {
  const { t } = useTranslation();
  const privileged = useCan('POST /leave-requests/{id}/approve');
  const canSetQuota = useCan('PUT /leave-balances');
  const currentYear = Number(toCompanyIsoDate().slice(0, 4));
  const shownYear = year ?? currentYear;
  const balances = useLeaveBalances(shownYear, userId);
  const [editing, setEditing] = useState<LeaveBalanceLine | null>(null);
  const setYear = (next: number) => onChange({ year: next === currentYear ? undefined : next });

  return (
    <section aria-label={t('leave.balances.label')} className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <div className="flex items-center gap-1">
          <Button
            variant="outline"
            size="icon"
            aria-label={t('leave.balances.prevYear')}
            disabled={shownYear <= 2000}
            onClick={() => setYear(shownYear - 1)}
          >
            <ChevronLeft />
          </Button>
          <span className="min-w-14 text-center font-semibold tabular-nums" aria-live="polite">
            {shownYear}
          </span>
          <Button
            variant="outline"
            size="icon"
            aria-label={t('leave.balances.nextYear')}
            disabled={shownYear >= 2100}
            onClick={() => setYear(shownYear + 1)}
          >
            <ChevronRight />
          </Button>
        </div>
        {privileged ? (
          <UserPicker
            value={userId ?? null}
            onChange={(id) => onChange({ user_id: id ?? undefined })}
            placeholder={t('leave.balances.me')}
            className="w-60"
          />
        ) : null}
      </div>

      {balances.isPending ? (
        <LoadingState />
      ) : balances.isError ? (
        <ErrorState error={balances.error} onRetry={() => void balances.refetch()} />
      ) : (
        <div className="overflow-x-auto rounded-lg border border-border">
          <table className="w-full text-sm">
            <thead className="bg-muted/50 text-left text-xs text-muted-foreground">
              <tr>
                <th scope="col" className="px-3 py-2 font-medium">
                  {t('leave.fields.type')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('leave.balances.allowance')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('leave.balances.used')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('leave.balances.pending')}
                </th>
                <th scope="col" className="px-3 py-2 text-right font-medium">
                  {t('leave.balances.remaining')}
                </th>
                {canSetQuota ? (
                  <th scope="col" className="px-3 py-2">
                    <span className="sr-only">{t('leave.fields.actions')}</span>
                  </th>
                ) : null}
              </tr>
            </thead>
            <tbody>
              {balances.data.balances.map((line) => (
                <tr key={line.leave_type.id} className="border-t border-border">
                  <th scope="row" className="px-3 py-2 text-left font-medium">
                    {line.leave_type.name}
                  </th>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {line.has_quota && line.allowance_days !== null ? (
                      formatDays(line.allowance_days)
                    ) : (
                      <span className="text-muted-foreground">{t('leave.balances.noQuota')}</span>
                    )}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">
                    {formatDays(line.used_days)}
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums text-muted-foreground">
                    {formatDays(line.pending_days)}
                  </td>
                  <td
                    className={cn(
                      'px-3 py-2 text-right font-semibold tabular-nums',
                      line.remaining_days !== null &&
                        line.remaining_days <= 0 &&
                        'text-destructive',
                    )}
                  >
                    {line.remaining_days === null ? '—' : formatDays(line.remaining_days)}
                  </td>
                  {canSetQuota ? (
                    <td className="px-3 py-2 text-right">
                      {line.has_quota ? (
                        <Button
                          variant="ghost"
                          size="sm"
                          aria-label={t('leave.balances.editNamed', { type: line.leave_type.name })}
                          onClick={() => setEditing(line)}
                        >
                          <Pencil />
                          {t('leave.balances.edit')}
                        </Button>
                      ) : null}
                    </td>
                  ) : null}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <p className="text-xs text-muted-foreground">{t('leave.balances.hint')}</p>

      <Dialog open={editing !== null} onOpenChange={(open) => !open && setEditing(null)}>
        <DialogContent className="sm:max-w-sm">
          {editing && balances.data ? (
            <QuotaForm
              line={editing}
              userId={balances.data.user_id}
              year={shownYear}
              onClose={() => setEditing(null)}
            />
          ) : null}
        </DialogContent>
      </Dialog>
    </section>
  );
}

function QuotaForm({
  line,
  userId,
  year,
  onClose,
}: {
  line: LeaveBalanceLine;
  userId: string;
  year: number;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const setBalance = useSetLeaveBalance();
  const [formError, setFormError] = useState<string | null>(null);
  const schema = z.object({
    allowance_days: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .refine((value) => /^\d{1,3}([.,]\d)?$/.test(value), t('leave.balances.invalid'))
      .refine((value) => Number(value.replace(',', '.')) <= 366, t('leave.balances.tooMany')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { allowance_days: String(line.allowance_days ?? '') },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await setBalance.mutateAsync({
        user_id: userId,
        leave_type_id: line.leave_type.id,
        year,
        allowance_days: Number(values.allowance_days.replace(',', '.')),
      });
      toast.success(t('leave.balances.saved', { type: line.leave_type.name, year }));
      onClose();
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {t('leave.balances.editTitle', { type: line.leave_type.name, year })}
        </DialogTitle>
        <DialogDescription>
          {t('leave.balances.editDescription', {
            used: formatDays(line.used_days),
            pending: formatDays(line.pending_days),
          })}
        </DialogDescription>
      </DialogHeader>
      <Field label={t('leave.balances.allowance')} error={errors.allowance_days?.message} required>
        {(control) => (
          <Input {...control} inputMode="decimal" {...form.register('allowance_days')} />
        )}
      </Field>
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
