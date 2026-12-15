import { useEffect, useRef, useState } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { ThreeDots } from '@/components/brand/three-dots';
import { authApi } from '../auth-api';
import { authErrorMessage } from '../auth-errors';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';

type State = { kind: 'loading' } | { kind: 'done' } | { kind: 'failed'; message: string };

export function VerifyEmailPage({ token }: { token: string | undefined }) {
  const { t } = useTranslation();
  const router = useRouter();
  const started = useRef(false);
  const [state, setState] = useState<State>(
    token ? { kind: 'loading' } : { kind: 'failed', message: t('auth.errors.invalidToken') },
  );

  useEffect(() => {
    if (!token || started.current) return; // le jeton est à usage unique : un seul envoi, même en StrictMode
    started.current = true;
    router.history.replace(window.location.pathname);
    authApi
      .verifyEmail(token)
      .then(() => setState({ kind: 'done' }))
      .catch((error: unknown) => setState({ kind: 'failed', message: authErrorMessage(error, t) }));
  }, [token, router, t]);

  return (
    <AuthCard
      title={t('auth.verify.title')}
      footer={
        <Link
          to="/login"
          search={{ notice: 'verified' }}
          className="font-medium text-primary hover:underline"
        >
          {t('auth.common.backToLogin')}
        </Link>
      }
    >
      {state.kind === 'loading' ? (
        <div role="status" aria-label={t('auth.verify.loading')} className="py-6">
          <ThreeDots />
        </div>
      ) : state.kind === 'done' ? (
        <Notice>{t('auth.verify.done')}</Notice>
      ) : (
        <FormAlert>{state.message}</FormAlert>
      )}
    </AuthCard>
  );
}
