import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { authApi } from '../auth-api';
import { applyApiError } from '../auth-errors';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';
import { PasswordField, TextField } from '../components/text-field';

export function RegisterPage() {
  const { t } = useTranslation();
  const [formError, setFormError] = useState<string | null>(null);
  const [sentTo, setSentTo] = useState<string | null>(null);

  const schema = z
    .object({
      company_name: z.string().trim().min(1, t('auth.validation.required')).max(100),
      name: z.string().trim().min(1, t('auth.validation.required')).max(100),
      email: z.email(t('auth.validation.email')).max(254),
      password: z.string().min(10, t('auth.validation.min10')).max(128),
      confirm: z.string(),
    })
    .refine((v) => v.password === v.confirm, {
      path: ['confirm'],
      message: t('auth.validation.mismatch'),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { company_name: '', name: '', email: '', password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ confirm: _confirm, ...body }) => {
    setFormError(null);
    try {
      await authApi.register(body);
      setSentTo(body.email);
    } catch (error) {
      setFormError(applyApiError(form, error, t));
    }
  });

  if (sentTo) {
    return (
      <AuthCard
        title={t('auth.register.sentTitle')}
        footer={
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t('auth.common.backToLogin')}
          </Link>
        }
      >
        <Notice>{t('auth.register.sentBody', { email: sentTo })}</Notice>
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title={t('auth.register.title')}
      subtitle={t('auth.register.subtitle')}
      footer={
        <>
          {t('auth.register.haveAccount')}{' '}
          <Link to="/login" className="font-medium text-primary hover:underline">
            {t('auth.register.login')}
          </Link>
        </>
      }
    >
      <form onSubmit={onSubmit} noValidate className="space-y-4">
        <TextField
          label={t('auth.register.company')}
          autoComplete="organization"
          autoFocus
          error={errors.company_name?.message}
          {...form.register('company_name')}
        />
        <TextField
          label={t('auth.register.name')}
          autoComplete="name"
          error={errors.name?.message}
          {...form.register('name')}
        />
        <TextField
          label={t('auth.common.email')}
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...form.register('email')}
        />
        <PasswordField
          label={t('auth.common.password')}
          autoComplete="new-password"
          hint={t('auth.validation.hint10')}
          error={errors.password?.message}
          {...form.register('password')}
        />
        <PasswordField
          label={t('auth.common.confirm')}
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...form.register('confirm')}
        />
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        <Button type="submit" className="w-full" disabled={isSubmitting}>
          {isSubmitting ? t('auth.register.submitting') : t('auth.register.submit')}
        </Button>
      </form>
    </AuthCard>
  );
}
