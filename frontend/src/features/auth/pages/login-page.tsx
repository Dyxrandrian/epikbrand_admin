import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, getRouteApi, useRouter } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { isApiError } from '@/api/api-error';
import { authApi } from '../auth-api';
import { applyApiError, authErrorMessage } from '../auth-errors';
import { useAuthStore } from '../auth-store';
import { signIn } from '../session';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';
import { PasswordField, TextField } from '../components/text-field';

// Identifiant de route : la page vit sous la mise en page sans chemin « auth-shell ».
const route = getRouteApi('/auth-shell/login');

export function LoginPage() {
  const { t } = useTranslation();
  const router = useRouter();
  const { redirect, notice } = route.useSearch();
  const endedReason = useAuthStore((s) => s.endedReason);
  const [formError, setFormError] = useState<string | null>(null);
  /** Adresse dont le compte n'est pas encore vérifié : on propose de renvoyer l'e-mail. */
  const [unverifiedEmail, setUnverifiedEmail] = useState<string | null>(null);
  const [resend, setResend] = useState<'idle' | 'sending' | 'sent'>('idle');

  const schema = z.object({
    email: z.email(t('auth.validation.email')),
    password: z.string().min(1, t('auth.validation.required')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { email: '', password: '' },
  });
  const { setFocus } = form;
  useEffect(() => setFocus('email'), [setFocus]); // focus initial sans autoFocus
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setUnverifiedEmail(null);
    setResend('idle');
    try {
      await signIn(values);
      router.history.replace(redirect ?? '/');
    } catch (error) {
      if (isApiError(error) && error.code === 'EMAIL_NOT_VERIFIED')
        setUnverifiedEmail(values.email);
      setFormError(applyApiError(form, error, t));
    }
  });

  const resendVerification = async () => {
    if (!unverifiedEmail) return;
    setResend('sending');
    try {
      await authApi.resendVerification(unverifiedEmail);
      setResend('sent');
    } catch (error) {
      setResend('idle');
      setFormError(authErrorMessage(error, t));
    }
  };

  const banner =
    endedReason === 'expired'
      ? t('auth.login.expired')
      : notice
        ? t(`auth.login.notice.${notice}` as const)
        : null;

  return (
    <AuthCard
      title={t('auth.login.title')}
      subtitle={t('auth.login.subtitle')}
      footer={
        <>
          {t('auth.login.noAccount')}{' '}
          <Link to="/register" className="font-medium text-primary hover:underline">
            {t('auth.login.register')}
          </Link>
        </>
      }
    >
      {banner ? <Notice>{banner}</Notice> : null}
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField
          label={t('auth.common.email')}
          type="email"
          autoComplete="username"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <PasswordField
          label={t('auth.common.password')}
          autoComplete="current-password"
          error={errors.password?.message}
          {...form.register('password')}
        />
        <div className="text-right">
          <Link to="/forgot-password" className="text-sm text-primary hover:underline">
            {t('auth.login.forgot')}
          </Link>
        </div>
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {unverifiedEmail && resend === 'sent' ? <Notice>{t('auth.login.resent')}</Notice> : null}
        {unverifiedEmail && resend !== 'sent' ? (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            disabled={resend === 'sending'}
            onClick={() => void resendVerification()}
          >
            {resend === 'sending' ? t('auth.login.resending') : t('auth.login.resend')}
          </Button>
        ) : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.login.submitting') : t('auth.login.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
