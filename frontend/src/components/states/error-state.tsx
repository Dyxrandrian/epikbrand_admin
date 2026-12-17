import { AlertTriangle } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CLIENT_ERROR_CODES, isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { StatusPageLink } from '@/components/status-page-link';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

interface ErrorStateProps {
  error: unknown;
  /** Relance la lecture (R29 : une erreur propose toujours de réessayer). */
  onRetry?: () => void;
  className?: string;
}

export function ErrorState({ error, onRetry, className }: ErrorStateProps) {
  const { t } = useTranslation();
  // Panne probable (réseau, serveur, délai) : la page de statut dit si un incident est en cours.
  const outage =
    isApiError(error) &&
    (error.status >= 500 ||
      error.code === CLIENT_ERROR_CODES.network ||
      error.code === CLIENT_ERROR_CODES.timeout);
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center gap-3 rounded-lg border border-destructive/30 bg-destructive/5 px-6 py-10 text-center',
        className,
      )}
    >
      <AlertTriangle className="size-5 text-destructive" aria-hidden />
      <p className="max-w-md text-sm text-foreground">{errorMessage(error, t)}</p>
      {onRetry ? (
        <Button size="sm" variant="outline" onClick={onRetry}>
          {t('actions.retry')}
        </Button>
      ) : null}
      {outage ? <StatusPageLink label={t('status.checkIncident')} /> : null}
    </div>
  );
}
