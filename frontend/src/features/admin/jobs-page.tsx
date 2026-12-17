import { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Page } from '@/components/page';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import { formatDateTime, formatNumber, formatRelative } from '@/lib/format';
import { useRunJob, useJobs } from './admin-api';
import type { JobInfo, JobName, JobRun, RunOutcome } from './admin-schemas';
import { ApiDocsLink } from './api-docs-link';

/** Tâches qui suppriment des données : la relance forcée le rappelle. */
const DESTRUCTIVE = new Set<JobName>([
  'purge-notifications',
  'purge-trash',
  'purge-orphan-files',
  'purge-audit-logs',
]);

/**
 * Tâches planifiées de l'entreprise : dernière exécution de chacune, lancement manuel
 * et lecture immédiate du résultat (admin).
 */
export function JobsPage() {
  const { t } = useTranslation();
  const jobs = useJobs();

  return (
    <Page title={t('jobs.title')} description={t('jobs.description')} actions={<ApiDocsLink />}>
      {jobs.isPending ? <LoadingState rows={6} /> : null}
      {jobs.isError ? <ErrorState error={jobs.error} onRetry={() => void jobs.refetch()} /> : null}
      {jobs.data ? (
        <div className="space-y-4">
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Clock className="size-4" aria-hidden />
            {jobs.data.enabled
              ? t('jobs.schedule', { time: jobs.data.run_at })
              : t('jobs.scheduleOff')}
          </p>
          <ul className="grid gap-3 xl:grid-cols-2">
            {jobs.data.jobs.map((job) => (
              <JobCard key={job.name} job={job} />
            ))}
          </ul>
        </div>
      ) : null}
    </Page>
  );
}

function JobCard({ job }: { job: JobInfo }) {
  const { t } = useTranslation();
  const run = useRunJob();
  const [outcome, setOutcome] = useState<RunOutcome | null>(null);
  const [confirmForce, setConfirmForce] = useState(false);
  const titleId = `job-${job.name}`;

  const launch = (force: boolean) =>
    run.mutate(
      { name: job.name, force },
      {
        onSuccess: (next) => {
          setOutcome(next);
          setConfirmForce(false);
          if (next.status === 'succeeded')
            toast.success(t('jobs.toastDone', { job: t(`jobs.names.${job.name}` as const) }));
          else if (next.status === 'failed') toast.error(t('jobs.toastFailed'));
        },
        onError: (error) => toast.error(errorMessage(error, t)),
      },
    );

  return (
    <li
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg border border-border bg-card p-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <h2 id={titleId} className="font-semibold">
            {t(`jobs.names.${job.name}` as const)}
          </h2>
          <p className="text-sm text-muted-foreground">{job.description}</p>
        </div>
        <Button
          size="sm"
          onClick={() => launch(false)}
          disabled={run.isPending}
          className="shrink-0"
        >
          {run.isPending ? <Loader2 className="animate-spin" aria-hidden /> : <Play aria-hidden />}
          {run.isPending ? t('jobs.running') : t('jobs.run')}
        </Button>
      </div>

      {outcome ? (
        <OutcomePanel
          outcome={outcome}
          busy={run.isPending}
          onForce={() => setConfirmForce(true)}
          onClose={() => setOutcome(null)}
        />
      ) : null}

      <LastRun run={job.last_run} />

      <ConfirmDialog
        open={confirmForce}
        onOpenChange={setConfirmForce}
        title={t('jobs.forceTitle')}
        description={
          DESTRUCTIVE.has(job.name) ? t('jobs.forceDestructive') : t('jobs.forceDescription')
        }
        confirmLabel={t('jobs.forceConfirm')}
        tone={DESTRUCTIVE.has(job.name) ? 'destructive' : undefined}
        onConfirm={() => launch(true)}
      />
    </li>
  );
}

/** Résultat de l'exécution qui vient d'être lancée : lu tout de suite, sans recharger. */
function OutcomePanel({
  outcome,
  busy,
  onForce,
  onClose,
}: {
  outcome: RunOutcome;
  busy: boolean;
  onForce: () => void;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  return (
    <section
      aria-live="polite"
      aria-label={t('jobs.outcome')}
      className="space-y-2 rounded-md border border-border bg-muted/40 p-3 text-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <p className="flex items-center gap-2 font-medium">
          {outcome.status === 'succeeded' ? (
            <CheckCircle2 className="size-4 text-[var(--status-good)]" aria-hidden />
          ) : outcome.status === 'failed' ? (
            <XCircle className="size-4 text-destructive" aria-hidden />
          ) : (
            <AlertTriangle className="size-4 text-[var(--status-warning)]" aria-hidden />
          )}
          {t(`jobs.outcomes.${outcome.status}` as const)}
        </p>
        <Button variant="ghost" size="sm" onClick={onClose}>
          {t('jobs.hide')}
        </Button>
      </div>
      {outcome.status === 'succeeded' ? <ResultList result={outcome.result} /> : null}
      {outcome.status === 'failed' ? (
        <p className="text-destructive">{outcome.error ?? t('jobs.unknownError')}</p>
      ) : null}
      {outcome.status === 'skipped' ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-muted-foreground">{t('jobs.skippedHint')}</p>
          <Button variant="outline" size="sm" onClick={onForce} disabled={busy}>
            <RotateCcw aria-hidden />
            {t('jobs.force')}
          </Button>
        </div>
      ) : null}
    </section>
  );
}

function LastRun({ run }: { run: JobRun | null }) {
  const { t } = useTranslation();
  if (!run) return <p className="text-xs text-muted-foreground">{t('jobs.never')}</p>;
  const duration =
    run.finished_at !== null
      ? new Date(run.finished_at).getTime() - new Date(run.started_at).getTime()
      : null;
  return (
    <div className="space-y-2 border-t border-border pt-3 text-xs">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
        <span className="font-medium text-foreground">{t('jobs.lastRun')}</span>
        {run.status === 'succeeded' ? (
          <StatusBadge tone="success">{t('jobs.status.succeeded')}</StatusBadge>
        ) : run.status === 'failed' ? (
          <StatusBadge tone="danger">{t('jobs.status.failed')}</StatusBadge>
        ) : (
          <StatusBadge tone="warning">{t('jobs.status.running')}</StatusBadge>
        )}
        <time dateTime={run.started_at} title={formatDateTime(run.started_at)}>
          {formatRelative(run.started_at)}
        </time>
        <span>{t(`jobs.triggeredBy.${run.triggered_by}` as const)}</span>
        {duration !== null ? (
          <span>{t('jobs.duration', { ms: formatNumber(duration) })}</span>
        ) : null}
        {run.attempts > 1 ? <span>{t('jobs.attempts', { count: run.attempts })}</span> : null}
      </div>
      {run.error ? <p className="text-destructive">{run.error}</p> : null}
      {run.status === 'succeeded' ? <ResultList result={run.result} compact /> : null}
    </div>
  );
}

const RESULT_KEYS = [
  'overdue',
  'generated',
  'templates',
  'tasks',
  'invoices',
  'projects',
  'expenses_due',
  'expenses_overdue',
  'leave_requests',
  'training_requests',
  'weekly',
  'monthly',
  'deleted',
  'retention_days',
  'disabled',
] as const;
type ResultKey = (typeof RESULT_KEYS)[number];
const isKnown = (key: string): key is ResultKey => (RESULT_KEYS as readonly string[]).includes(key);

function ResultList({
  result,
  compact = false,
}: {
  result: Record<string, unknown> | null;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  const entries = Object.entries(result ?? {});
  if (entries.length === 0) return <p className="text-muted-foreground">{t('jobs.noResult')}</p>;
  if (result?.disabled === true)
    return <p className="text-muted-foreground">{t('jobs.disabled')}</p>;
  const label = (key: string) =>
    isKnown(key) ? t(`jobs.resultKeys.${key}` as const) : key.replace(/_/g, ' ');
  const value = (v: unknown) =>
    typeof v === 'number'
      ? formatNumber(v)
      : typeof v === 'boolean'
        ? v
          ? '✓'
          : '—'
        : typeof v === 'string'
          ? v
          : JSON.stringify(v);
  return (
    <dl
      className={
        compact
          ? 'flex flex-wrap gap-x-4 gap-y-1 text-muted-foreground'
          : 'grid grid-cols-2 gap-x-4 gap-y-1 sm:grid-cols-3'
      }
    >
      {entries.map(([key, v]) => (
        <div key={key} className={compact ? 'flex gap-1' : 'flex flex-col'}>
          <dt className={compact ? '' : 'text-xs text-muted-foreground first-letter:uppercase'}>
            {label(key)}
            {compact ? ' :' : ''}
          </dt>
          <dd
            className={
              compact ? 'tabular-nums text-foreground' : 'text-base font-semibold tabular-nums'
            }
          >
            {value(v)}
          </dd>
        </div>
      ))}
    </dl>
  );
}
