import { useEffect, useRef, useState } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ThreeDots } from '@/components/brand/three-dots';
import { authApi } from '../auth-api';
import { authErrorMessage } from '../auth-errors';
import { isAuthenticated } from '../auth-store';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';
import { signOut } from '../session';

type State =
  { kind: 'loading' } | { kind: 'done'; email: string } | { kind: 'failed'; message: string };

/** Lien reçu à la nouvelle adresse : l'adresse change ici, et toutes les sessions sont fermées. */
export function ConfirmEmailChangePage({ token }: { token: string | undefined }) {
  const { t } = useTranslation();
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<State>(
    token ? { kind: 'loading' } : { kind: 'failed', message: t('auth.errors.invalidToken') },
  );

  useEffect(() => {
    if (!token || started.current) return; // jeton à usage unique : un seul envoi, même en StrictMode
    started.current = true;
    router.history.replace(window.location.pathname);
    authApi
      .confirmEmailChange(token)
      .then(async ({ email }) => {
        // Le serveur a fermé toutes les sessions : on termine aussi celle de cet onglet.
        if (isAuthenticated()) await signOut();
        setState({ kind: 'done', email });
      })
      .catch((error: unknown) => setState({ kind: 'failed', message: authErrorMessage(error, t) }));
  }, [token, router, t]);

  return (
    <AuthCard
      title={t('auth.emailChange.title')}
      footer={
        <Link
          to="/login"
          search={state.kind === 'done' ? { notice: 'emailChanged' } : {}}
          className="font-medium text-primary hover:underline"
        >
          {t('auth.common.backToLogin')}
        </Link>
      }
    >
      {state.kind === 'loading' ? (
        <div className="py-6">
          <ThreeDots label={t('auth.emailChange.loading')} />
        </div>
      ) : state.kind === 'done' ? (
        <Notice>{t('auth.emailChange.done', { email: state.email })}</Notice>
      ) : (
        <FormAlert>{state.message}</FormAlert>
      )}
    </AuthCard>
  );
}
