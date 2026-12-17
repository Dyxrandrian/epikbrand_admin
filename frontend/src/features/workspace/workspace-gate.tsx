import { useEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { ThreeDots } from '@/components/brand/three-dots';
import { Logo } from '@/components/brand/logo';
import { StatusPageLink } from '@/components/status-page-link';
import { Button } from '@/components/ui/button';
import { mainOrigin } from '@/config/workspace';
import { applyBranding } from './apply-branding';
import { loadWorkspace, useWorkspaceStore } from './workspace-store';

/**
 * Charge l'habillage de l'espace avant tout affichage (la page de connexion apparaît directement
 * à ses couleurs) et l'applique. Sous-domaine inconnu : page « espace introuvable ».
 */
export function WorkspaceGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const state = useWorkspaceStore();

  useEffect(() => {
    void loadWorkspace();
  }, []);
  useEffect(() => {
    applyBranding(state.status === 'ready' ? state.branding : null);
  }, [state]);

  if (state.status === 'loading') {
    return (
      <div className="grid min-h-dvh place-items-center">
        <ThreeDots label={t('workspace.loading')} />
      </div>
    );
  }
  if (state.status === 'not_found' || state.status === 'error') {
    const missing = state.status === 'not_found';
    return (
      <main className="grid min-h-dvh place-items-center bg-background px-4">
        <div className="max-w-sm space-y-4 text-center">
          <Logo className="mx-auto h-8 w-auto" />
          <h1 className="text-xl font-semibold text-foreground">
            {missing ? t('workspace.notFoundTitle') : t('workspace.errorTitle')}
          </h1>
          <p className="text-sm text-muted-foreground">
            {missing ? t('workspace.notFoundText') : t('workspace.errorText')}
          </p>
          {missing ? (
            <Button asChild variant="outline">
              <a href={mainOrigin()}>{t('workspace.goMain')}</a>
            </Button>
          ) : (
            <Button variant="outline" onClick={() => void loadWorkspace()}>
              {t('workspace.retry')}
            </Button>
          )}
          {missing ? null : (
            <div>
              <StatusPageLink label={t('status.checkIncident')} />
            </div>
          )}
        </div>
      </main>
    );
  }
  return children;
}
