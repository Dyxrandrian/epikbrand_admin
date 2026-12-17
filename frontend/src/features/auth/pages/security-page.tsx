import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import { authApi, type SessionInfo } from '../auth-api';
import { applyApiError, authErrorMessage } from '../auth-errors';
import { useAuthStore } from '../auth-store';
import { reloadProfile, signOut } from '../session';
import { FormAlert, Notice } from '../components/auth-layout';
import { PasswordField, TextField } from '../components/text-field';

const SESSIONS_KEY = ['auth', 'sessions'] as const;
const dateFormat = new Intl.DateTimeFormat('fr-FR', { dateStyle: 'medium', timeStyle: 'short' });

export function SecurityPage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-3xl space-y-8 p-6">
      <header>
        <h1 className="text-2xl font-semibold text-foreground">{t('auth.security.title')}</h1>
        <p className="text-sm text-muted-foreground">{t('auth.security.subtitle')}</p>
      </header>
      <EmailCard />
      <ChangePasswordCard />
      <SessionsCard />
    </div>
  );
}

/** Changement d'adresse : il ne prend effet qu'au clic sur le lien envoyé à la nouvelle adresse. */
function EmailCard() {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const [formError, setFormError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const current = profile?.email ?? '';
  const pending = profile?.pending_email ?? null;

  const schema = z.object({
    new_email: z
      .string()
      .trim()
      .toLowerCase()
      .email(t('auth.security.emailInvalid'))
      .max(254)
      .refine((v) => v !== current.toLowerCase(), t('auth.security.emailSame')),
    current_password: z.string().min(1, t('auth.validation.required')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { new_email: '', current_password: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setSent(null);
    try {
      const result = await authApi.requestEmailChange(values);
      form.reset();
      setSent(result.pending_email);
      await reloadProfile();
    } catch (error) {
      setFormError(applyApiError(form, error, t));
    }
  });

  const cancel = useMutation({
    mutationFn: () => authApi.cancelEmailChange(),
    onSuccess: async () => {
      setSent(null);
      await reloadProfile();
    },
  });

  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <h2 className="text-base font-semibold text-foreground">{t('auth.security.emailTitle')}</h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{t('auth.security.emailHelp')}</p>
      <p className="mb-4 text-sm">
        <span className="text-muted-foreground">{t('auth.security.emailCurrent')} : </span>
        <span className="font-medium text-foreground">{current}</span>
      </p>
      {pending ? (
        <div className="mb-4 flex flex-wrap items-center gap-3 rounded-md border border-border bg-muted/40 p-3">
          <p className="min-w-0 flex-1 text-sm text-foreground">
            {t('auth.security.emailPending', { email: pending })}
          </p>
          <Button
            size="sm"
            variant="outline"
            disabled={cancel.isPending}
            onClick={() => cancel.mutate()}
          >
            {t('auth.security.emailCancel')}
          </Button>
        </div>
      ) : null}
      <form onSubmit={onSubmit} noValidate className="max-w-sm space-y-4">
        <TextField
          label={t('auth.security.emailNew')}
          type="email"
          autoComplete="email"
          error={errors.new_email?.message}
          {...form.register('new_email')}
        />
        <PasswordField
          label={t('auth.security.current')}
          autoComplete="current-password"
          error={errors.current_password?.message}
          {...form.register('current_password')}
        />
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {cancel.isError ? <FormAlert>{authErrorMessage(cancel.error, t)}</FormAlert> : null}
        {sent ? <Notice>{t('auth.security.emailSent', { email: sent })}</Notice> : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('auth.common.saving') : t('auth.security.emailSubmit')}
        </Button>
      </form>
    </section>
  );
}

function ChangePasswordCard() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const sessionId = useAuthStore((s) => s.sessionId);
  const [formError, setFormError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const schema = z
    .object({
      current_password: z.string().min(1, t('auth.validation.required')),
      new_password: z.string().min(12, t('auth.validation.min12')).max(128),
      confirm: z.string(),
    })
    .refine((v) => v.new_password === v.confirm, {
      path: ['confirm'],
      message: t('auth.validation.mismatch'),
    });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { current_password: '', new_password: '', confirm: '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ current_password, new_password }) => {
    setFormError(null);
    setDone(false);
    try {
      await authApi.changePassword({
        current_password,
        new_password,
        ...(sessionId ? { keep_session_id: sessionId } : {}),
      });
      form.reset();
      setDone(true);
      await queryClient.invalidateQueries({ queryKey: SESSIONS_KEY });
    } catch (error) {
      setFormError(applyApiError(form, error, t));
    }
  });

  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <h2 className="text-base font-semibold text-foreground">
        {t('auth.security.passwordTitle')}
      </h2>
      <p className="mt-1 mb-4 text-sm text-muted-foreground">{t('auth.security.passwordHelp')}</p>
      <form onSubmit={onSubmit} noValidate className="max-w-sm space-y-4">
        <PasswordField
          label={t('auth.security.current')}
          autoComplete="current-password"
          error={errors.current_password?.message}
          {...form.register('current_password')}
        />
        <PasswordField
          label={t('auth.common.newPassword')}
          autoComplete="new-password"
          hint={t('auth.validation.hint12')}
          error={errors.new_password?.message}
          {...form.register('new_password')}
        />
        <PasswordField
          label={t('auth.common.confirm')}
          autoComplete="new-password"
          error={errors.confirm?.message}
          {...form.register('confirm')}
        />
        {formError ? <FormAlert>{formError}</FormAlert> : null}
        {done ? <Notice>{t('auth.security.passwordDone')}</Notice> : null}
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('auth.common.saving') : t('auth.security.passwordSubmit')}
        </Button>
      </form>
    </section>
  );
}

/** Confirmation en deux temps, en attendant la boîte de dialogue commune de F5 (R34). */
function ConfirmButton({
  label,
  confirmLabel,
  onConfirm,
  disabled,
}: {
  label: string;
  confirmLabel: string;
  onConfirm: () => void;
  disabled?: boolean;
}) {
  const [armed, setArmed] = useState(false);
  return armed ? (
    <span className="inline-flex gap-2">
      <Button size="sm" variant="destructive" disabled={disabled} onClick={onConfirm}>
        {confirmLabel}
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setArmed(false)}>
        ✕
      </Button>
    </span>
  ) : (
    <Button size="sm" variant="outline" disabled={disabled} onClick={() => setArmed(true)}>
      {label}
    </Button>
  );
}

function SessionsCard() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const currentId = useAuthStore((s) => s.sessionId);
  const sessions = useQuery({ queryKey: SESSIONS_KEY, queryFn: () => authApi.sessions() });

  const revoke = useMutation({
    mutationFn: (id: string) => authApi.revokeSession(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: SESSIONS_KEY }),
  });
  const everywhere = useMutation({ mutationFn: () => signOut({ everywhere: true }) });

  return (
    <section className="rounded-lg border border-border bg-card p-6">
      <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-foreground">
            {t('auth.security.sessionsTitle')}
          </h2>
          <p className="text-sm text-muted-foreground">{t('auth.security.sessionsHelp')}</p>
        </div>
        <ConfirmButton
          label={t('auth.security.logoutAll')}
          confirmLabel={t('auth.security.confirm')}
          disabled={everywhere.isPending}
          onConfirm={() => everywhere.mutate()}
        />
      </div>

      {sessions.isPending ? (
        <output className="block text-sm text-muted-foreground">
          {t('auth.security.loading')}
        </output>
      ) : sessions.isError ? (
        <FormAlert>
          {authErrorMessage(sessions.error, t)}{' '}
          <button className="underline" onClick={() => void sessions.refetch()}>
            {t('auth.security.retry')}
          </button>
        </FormAlert>
      ) : sessions.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('auth.security.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {sessions.data.map((s: SessionInfo, index) => {
            const isCurrent = s.session_id !== null && s.session_id === currentId;
            return (
              <li
                key={s.session_id ?? index}
                className="flex flex-wrap items-center justify-between gap-3 py-3"
              >
                <div className="min-w-0 space-y-0.5">
                  <p className="truncate text-sm font-medium text-foreground">
                    {s.user_agent ?? t('auth.security.unknownDevice')}
                    {isCurrent ? (
                      <span className="ml-2 rounded-full bg-[var(--status-success-bg,#ECFDF5)] px-2 py-0.5 text-[11px] font-semibold text-[#047857]">
                        {t('auth.security.current')}
                      </span>
                    ) : null}
                  </p>
                  <p className="text-xs text-muted-foreground tabular-nums">
                    {s.ip_address ?? '—'} ·{' '}
                    {s.last_active_at ? dateFormat.format(new Date(s.last_active_at)) : '—'}
                  </p>
                </div>
                {!isCurrent && s.session_id ? (
                  <ConfirmButton
                    label={t('auth.security.revoke')}
                    confirmLabel={t('auth.security.confirm')}
                    disabled={revoke.isPending}
                    onConfirm={() => revoke.mutate(s.session_id as string)}
                  />
                ) : null}
              </li>
            );
          })}
        </ul>
      )}
      {revoke.isError ? (
        <div className="mt-3">
          <FormAlert>{authErrorMessage(revoke.error, t)}</FormAlert>
        </div>
      ) : null}
    </section>
  );
}
