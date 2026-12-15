import { useEffect, type ReactNode } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ThreeDots } from '@/components/brand/three-dots';
import { useAuthStore } from './auth-store';
import { bootstrapSession, initSession } from './session';

initSession();

/** Bloque l'affichage tant que la session n'est pas restaurée, pour éviter tout clignotement de la page de connexion. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { t } = useTranslation();
  const status = useAuthStore((s) => s.status);
  useEffect(() => {
    void bootstrapSession();
  }, []);

  if (status === 'booting') {
    return (
      <div
        role="status"
        aria-label={t('auth.session.loading')}
        className="grid min-h-dvh place-items-center bg-background"
      >
        <ThreeDots />
      </div>
    );
  }
  return children;
}

/** À la fin d'une session : vide le cache (R12) et renvoie vers la connexion. */
export function SessionEffects() {
  const queryClient = useQueryClient();
  const router = useRouter();
  useEffect(
    () =>
      useAuthStore.subscribe((state, previous) => {
        if (previous.status !== 'authenticated' || state.status !== 'anonymous') return;
        queryClient.clear();
        const here = router.state.location.href;
        void router.navigate({
          to: '/login',
          search: state.endedReason === 'expired' ? { redirect: here } : {},
        });
      }),
    [queryClient, router],
  );
  return null;
}
