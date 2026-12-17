import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useRouter } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { authApi } from '../auth-api';
import { applyApiError } from '../auth-errors';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';
import { PasswordField } from '../components/text-field';

interface Props {
  mode: 'reset' | 'invitation';
  token: string | undefined;
}

export function TokenPasswordPage({ mode, token: tokenFromUrl }: Props) {
  const { t } = useTranslation();
  const router = useRouter();
  const [token] = useState(tokenFromUrl); // gardé en mémoire, retiré de l'adresse
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (tokenFromUrl) router.history.replace(window.location.pathname); // le jeton ne reste pas dans l'historique
  }, [tokenFromUrl, router]);

  const field = mode === 'reset' ? 'new_password' : 'password';
  const schema = z
    .object({
      [field]: z.string().min(12, t('auth.validation.min12')).max(128),
      confirm: z.string(),
    })
    .refine((v) => v[field] === v.confirm, {
      path: ['confirm'],
      message: t('auth.validation.mismatch'),
    });
  type Values = Record<string, string>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { [field]: '', confirm: '' },
  });
  const { setFocus } = form;
  useEffect(() => setFocus(field), [setFocus, field]); // focus initial sans autoFocus
  const { errors, isSubmitting } = form.formState;

  if (!token) {
    return (
      <AuthCard title={t(`auth.${mode}.title`)}>
        <FormAlert>{t('auth.errors.invalidToken')}</FormAlert>
        <Link
          to="/login"
          className="block text-center text-sm font-medium text-primary hover:underline"
        >
          {t('auth.common.backToLogin')}
        </Link>
      </AuthCard>
    );
  }

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const password = values[field] ?? '';
    try {
      if (mode === 'reset') await authApi.resetPassword(token, password);
      else await authApi.acceptInvitation(token, password);
      router.history.replace(`/login?notice=${mode === 'reset' ? 'reset' : 'invited'}`);
    } catch (error) {
      setFormError(applyApiError(form, error, t));
    }
  });

  return (
    <AuthCard title={t(`auth.${mode}.title`)} subtitle={t(`auth.${mode}.subtitle`)}>
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <PasswordField
          label={t('auth.common.newPassword')}
          autoComplete="new-password"
          hint={t('auth.validation.hint12')}
          error={errors[field]?.message}
          {...form.register(field)}
        />
        <PasswordField
          label={t('auth.common.confirm')}
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...form.register('confirm')}
        />
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.common.saving') : t(`auth.${mode}.submit`)}
        </Button>
      </form>
      {formError && !Object.keys(errors).length ? null : (
        <Notice>{t('auth.common.tokenOnce')}</Notice>
      )}
    </AuthCard>
  );
}
