import { CheckCircle2, WifiOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { onConnectivityRestored, retryNow, useConnectivity } from '@/api/connectivity';
import { queryClient } from '@/api/query-client';
import { Button } from '@/components/ui/button';
import { StatusPageLink } from '@/components/status-page-link';

// Au retour de la liaison, les écrans restés en erreur se rechargent d'eux-mêmes.
onConnectivityRestored(() => {
  void queryClient.refetchQueries({
    type: 'active',
    predicate: (query) => query.state.status === 'error',
  });
});

/**
 * Bandeau « Connexion perdue / rétablie » : visible partout (pages publiques comprises), annoncé
 * poliment aux lecteurs d'écran, sans bloquer l'écran ni masquer les données déjà chargées.
 */
export function ConnectionBanner() {
  const { t } = useTranslation();
  const status = useConnectivity((s) => s.status);
  const restored = useConnectivity((s) => s.restored);
  const checking = useConnectivity((s) => s.checking);
  const down = status !== 'online';

  return (
    // La région reste montée : les lecteurs d'écran annoncent ce qui y apparaît.
    <output className="pointer-events-none fixed inset-x-0 top-2 z-[60] flex justify-center px-3 print:hidden">
      {down ? (
        <div className="pointer-events-auto flex max-w-xl flex-wrap items-center gap-x-3 gap-y-1 rounded-lg border border-warning/40 bg-warning-bg px-4 py-2 text-sm text-warning shadow-md">
          <WifiOff className="size-4 shrink-0" aria-hidden />
          <span className="font-medium">
            {status === 'offline' ? t('connection.offline') : t('connection.unreachable')}
          </span>
          <span className="text-foreground">{t('connection.keepWorking')}</span>
          <Button
            variant="outline"
            size="sm"
            className="h-7"
            disabled={checking}
            onClick={retryNow}
          >
            {checking ? t('connection.retrying') : t('connection.retry')}
          </Button>
          {status === 'unreachable' ? <StatusPageLink className="text-warning" /> : null}
        </div>
      ) : restored ? (
        <div className="pointer-events-auto flex items-center gap-2 rounded-lg border border-success/40 bg-success-bg px-4 py-2 text-sm font-medium text-success shadow-md">
          <CheckCircle2 className="size-4 shrink-0" aria-hidden />
          {t('connection.restored')}
        </div>
      ) : null}
    </output>
  );
}
