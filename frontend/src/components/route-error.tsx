import { useEffect } from 'react';
import { Link, useRouter, type ErrorComponentProps } from '@tanstack/react-router';
import { AlertTriangle, RefreshCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { StatusPageLink } from '@/components/status-page-link';
import { Button } from '@/components/ui/button';

/** Morceau de code introuvable : l'application a été mise à jour depuis l'ouverture de l'onglet. */
function isStaleChunk(error: unknown): boolean {
  const message = error instanceof Error ? error.message : String(error);
  return /dynamically imported module|Importing a module script failed|error loading dynamically imported module|Failed to fetch module/i.test(
    message,
  );
}

/**
 * Erreur pendant le chargement ou l'affichage d'une page : affichée à la place de la page seule,
 * le menu et la barre du haut restent utilisables.
 */
export function RouteError({ error, reset }: ErrorComponentProps) {
  const { t } = useTranslation();
  const router = useRouter();
  const stale = isStaleChunk(error);

  useEffect(() => {
    console.error('Erreur de page :', error);
  }, [error]);

  return (
    <div className="mx-auto flex max-w-lg flex-col items-center gap-4 px-6 py-16 text-center">
      {stale ? (
        <RefreshCw className="size-6 text-muted-foreground" aria-hidden />
      ) : (
        <AlertTriangle className="size-6 text-destructive" aria-hidden />
      )}
      <h1 className="text-xl font-semibold">
        {stale ? t('routeError.updatedTitle') : t('errorPage.title')}
      </h1>
      <p className="text-sm text-muted-foreground">
        {stale ? t('routeError.updatedText') : t('errorPage.description')}
      </p>
      {import.meta.env.DEV && !stale && error instanceof Error ? (
        <pre className="max-w-full overflow-auto rounded-md border bg-card p-3 text-left text-xs">
          {t('errorPage.detail')} : {error.message}
        </pre>
      ) : null}
      <div className="flex flex-wrap justify-center gap-2">
        {stale ? (
          <Button onClick={() => window.location.reload()}>{t('actions.reload')}</Button>
        ) : (
          <Button
            onClick={() => {
              reset();
              void router.invalidate();
            }}
          >
            {t('actions.retry')}
          </Button>
        )}
        <Button variant="outline" asChild>
          <Link to="/">{t('shell.backHome')}</Link>
        </Button>
      </div>
      {stale ? null : <StatusPageLink label={t('status.checkIncident')} />}
    </div>
  );
}
