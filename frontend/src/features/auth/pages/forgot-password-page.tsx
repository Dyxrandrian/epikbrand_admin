import { useEffect, useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { authApi } from '../auth-api';
import { applyApiError } from '../auth-errors';
import { AuthCard, FormAlert, Notice } from '../components/auth-layout';
import { TextField } from '../components/text-field';

export function ForgotPasswordPage() {
  const { t } = useTranslation();
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const schema = z.object({ email: z.email(t('auth.validation.email')) });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '' } });
  const { setFocus } = form;
  useEffect(() => setFocus('email'), [setFocus]); // focus initial sans autoFocus
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ email }) => {
    setFormError(null);
    try {
      await authApi.forgotPassword(email);
      setSent(true); // même message que l'adresse existe ou non : on ne révèle rien
    } catch (error) {
      setFormError(applyApiError(form, error, t));
    }
  });

  return (
    <AuthCard
      title={t('auth.forgot.title')}
      subtitle={sent ? undefined : t('auth.forgot.subtitle')}
      footer={
        <Link to="/login" className="font-medium text-primary hover:underline">
          {t('auth.common.backToLogin')}
        </Link>
      }
    >
      {sent ? (
        <Notice>{t('auth.forgot.sent')}</Notice>
      ) : (
        <form onSubmit={onSubmit} noValidate className="space-y-4">
          <TextField
            label={t('auth.common.email')}
            type="email"
            autoComplete="email"
            error={errors.email?.message}
            {...form.register('email')}
          />
          {formError ? <FormAlert>{formError}</FormAlert> : null}
          <Button type="submit" className="w-full" disabled={isSubmitting}>
            {isSubmitting ? t('auth.forgot.submitting') : t('auth.forgot.submit')}
          </Button>
        </form>
      )}
    </AuthCard>
  );
}
