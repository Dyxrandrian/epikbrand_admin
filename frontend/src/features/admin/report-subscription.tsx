import { Loader2, Mail, Send } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useCan } from '@/features/auth';
import {
  useDeleteReportSubscription,
  useReportSubscription,
  useSendTestReport,
  useSetReportSubscription,
} from './admin-api';
import { REPORT_FREQUENCIES, type ReportFrequency } from './admin-schemas';

/**
 * Abonnement aux rapports périodiques par e-mail (admin, manager) : hebdomadaire ou mensuel,
 * pause, désabonnement et envoi d'essai. Jamais de salaires dans ces e-mails.
 */
export function ReportSubscriptionSection() {
  const allowed = useCan('GET /me/report-subscription');
  if (!allowed) return null;
  return <ReportSubscriptionCard />;
}

function ReportSubscriptionCard() {
  const { t } = useTranslation();
  const sub = useReportSubscription();
  const save = useSetReportSubscription();
  const remove = useDeleteReportSubscription();
  const test = useSendTestReport();
  const busy = save.isPending || remove.isPending;

  const choose = (frequency: ReportFrequency | 'none') => {
    if (frequency === 'none') {
      remove.mutate(undefined, {
        onSuccess: () => toast.success(t('reportSubscription.unsubscribed')),
        onError: (error) => toast.error(errorMessage(error, t)),
      });
      return;
    }
    save.mutate(
      { frequency, is_active: true },
      {
        onSuccess: () => toast.success(t('reportSubscription.saved')),
        onError: (error) => toast.error(errorMessage(error, t)),
      },
    );
  };

  const togglePause = () => {
    if (!sub.data?.frequency) return;
    const resume = !sub.data.is_active;
    save.mutate(
      { frequency: sub.data.frequency, is_active: resume },
      {
        onSuccess: () =>
          toast.success(resume ? t('reportSubscription.resumed') : t('reportSubscription.paused')),
        onError: (error) => toast.error(errorMessage(error, t)),
      },
    );
  };

  const current: ReportFrequency | 'none' =
    sub.data?.subscribed && sub.data.frequency ? sub.data.frequency : 'none';

  return (
    <Section
      title={t('reportSubscription.title')}
      description={t('reportSubscription.description')}
    >
      {sub.isPending ? <LoadingState rows={2} /> : null}
      {sub.isError ? <ErrorState error={sub.error} onRetry={() => void sub.refetch()} /> : null}
      {sub.data ? (
        <div className="space-y-4">
          <fieldset className="space-y-2" disabled={busy}>
            <legend className="mb-2 text-sm font-medium">
              {t('reportSubscription.frequency')}
            </legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {(['none', ...REPORT_FREQUENCIES] as const).map((value) => (
                <Label
                  key={value}
                  className="flex cursor-pointer items-start gap-2 rounded-md border border-border p-3 font-normal has-[:checked]:border-primary has-[:checked]:bg-primary/5 has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring"
                >
                  <input
                    type="radio"
                    name="report-frequency"
                    value={value}
                    checked={current === value}
                    onChange={() => choose(value)}
                    className="mt-0.5 accent-[var(--primary)]"
                  />
                  <span>
                    <span className="block font-medium">
                      {t(`reportSubscription.options.${value}` as const)}
                    </span>
                    <span className="block text-xs text-muted-foreground">
                      {t(`reportSubscription.hints.${value}` as const)}
                    </span>
                  </span>
                </Label>
              ))}
            </div>
          </fieldset>

          {sub.data.subscribed ? (
            <div className="space-y-1 rounded-md bg-muted/50 p-3 text-sm">
              <p className="flex items-center gap-2 font-medium">
                <Mail className="size-4" aria-hidden />
                {sub.data.is_active
                  ? t('reportSubscription.active')
                  : t('reportSubscription.inactive')}
              </p>
              {sub.data.schedule ? (
                <p className="text-muted-foreground">{sub.data.schedule}</p>
              ) : null}
              {sub.data.last_report_period ? (
                <p className="text-xs text-muted-foreground">
                  {t('reportSubscription.lastPeriod', { period: sub.data.last_report_period })}
                </p>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap gap-2">
            {sub.data.subscribed ? (
              <Button variant="outline" size="sm" onClick={togglePause} disabled={busy}>
                {sub.data.is_active
                  ? t('reportSubscription.pause')
                  : t('reportSubscription.resume')}
              </Button>
            ) : null}
            <Button
              variant="outline"
              size="sm"
              disabled={test.isPending}
              onClick={() =>
                test.mutate(undefined, {
                  onSuccess: () => toast.success(t('reportSubscription.testSent')),
                  onError: (error) => toast.error(errorMessage(error, t)),
                })
              }
            >
              {test.isPending ? (
                <Loader2 className="animate-spin" aria-hidden />
              ) : (
                <Send aria-hidden />
              )}
              {t('reportSubscription.test')}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">{t('reportSubscription.noSalaries')}</p>
        </div>
      ) : null}
    </Section>
  );
}
