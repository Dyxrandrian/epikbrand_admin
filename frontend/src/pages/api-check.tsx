import { useState, type ReactNode } from 'react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ApiError, isApiError } from '@/api/api-error';
import { api } from '@/api/client';
import { errorMessage } from '@/api/error-message';
import { unwrap } from '@/api/unwrap';
import { Button } from '@/components/ui/button';
import {
  formatDate,
  formatDateTime,
  formatMoney,
  formatRelative,
  toCompanyIsoDate,
} from '@/lib/format';

/** Corps d'une 422 tel que le backend l'envoie, passé par le même chemin qu'une vraie réponse. */
const SIMULATED_422 = {
  statusCode: 422,
  error: {
    code: 'INVALID_REFERENCE',
    message: 'Une référence est invalide.',
    details: [{ field: 'client_id', reason: 'not_found', message: 'Ce client est introuvable.' }],
  },
  path: '/api/v1/invoices',
  timestamp: new Date().toISOString(),
};

async function fetchHealth() {
  return unwrap(await api.GET('/health'));
}

function simulate422(): Promise<never> {
  const response = new Response(JSON.stringify(SIMULATED_422), {
    status: 422,
    headers: { 'Content-Type': 'application/json' },
  });
  return Promise.reject(ApiError.fromResponse(response, SIMULATED_422));
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="space-y-3 rounded-lg border border-border bg-card p-5">
      <h2 className="text-base font-semibold text-foreground">{title}</h2>
      {children}
    </section>
  );
}

export function ApiCheckPage() {
  const { t } = useTranslation();
  const health = useQuery({ queryKey: ['dev', 'health'], queryFn: fetchHealth });
  const simulation = useMutation({ mutationFn: simulate422 });
  const simulatedError = isApiError(simulation.error) ? simulation.error : null;
  const [sample] = useState(() => new Date(Date.now() - 5 * 60_000));

  return (
    <main className="mx-auto max-w-3xl space-y-6 p-6">
      <header className="space-y-1">
        <h1 className="text-2xl font-semibold text-foreground">{t('apiCheck.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('apiCheck.intro')}</p>
      </header>

      <Section title={t('apiCheck.health')}>
        {health.isPending && <p className="text-sm text-muted-foreground">{t('states.loading')}</p>}
        {health.isError && (
          <div className="space-y-2">
            <p role="alert" className="text-sm text-destructive">
              {errorMessage(health.error, t)}
            </p>
            {isApiError(health.error) && (
              <p className="font-mono text-xs text-muted-foreground">
                {health.error.code} · {health.error.status}
              </p>
            )}
            <Button size="sm" variant="outline" onClick={() => void health.refetch()}>
              {t('actions.retry')}
            </Button>
          </div>
        )}
        {health.isSuccess && (
          <pre className="overflow-x-auto rounded-md bg-muted p-3 font-mono text-xs text-foreground">
            {JSON.stringify(health.data, null, 2)}
          </pre>
        )}
      </Section>

      <Section title={t('apiCheck.simulated')}>
        <Button size="sm" variant="outline" onClick={() => simulation.mutate()}>
          {t('apiCheck.simulate')}
        </Button>
        {simulatedError && (
          <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
            <dt className="text-muted-foreground">{t('apiCheck.status')}</dt>
            <dd className="font-mono">{simulatedError.status}</dd>
            <dt className="text-muted-foreground">{t('apiCheck.code')}</dt>
            <dd className="font-mono">{simulatedError.code}</dd>
            <dt className="text-muted-foreground">{t('apiCheck.message')}</dt>
            <dd role="alert">{errorMessage(simulatedError, t)}</dd>
            <dt className="text-muted-foreground">{t('apiCheck.fields')}</dt>
            <dd>
              <ul>
                {Object.entries(simulatedError.fieldErrors()).map(([field, message]) => (
                  <li key={field}>
                    <span className="font-mono">{field}</span> : {message}
                  </li>
                ))}
              </ul>
            </dd>
          </dl>
        )}
      </Section>

      <Section title={t('apiCheck.formats')}>
        <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm tabular-nums">
          <dt className="text-muted-foreground">{t('apiCheck.money')}</dt>
          <dd>{formatMoney('1250000.50')}</dd>
          <dt className="text-muted-foreground">{t('apiCheck.date')}</dt>
          <dd>{formatDate('2026-12-31')}</dd>
          <dt className="text-muted-foreground">{t('apiCheck.dateTime')}</dt>
          <dd>{formatDateTime(sample)}</dd>
          <dt className="text-muted-foreground">{t('apiCheck.relative')}</dt>
          <dd>{formatRelative(sample)}</dd>
          <dt className="text-muted-foreground">{t('apiCheck.today')}</dt>
          <dd>{toCompanyIsoDate()}</dd>
        </dl>
      </Section>
    </main>
  );
}
