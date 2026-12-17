import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Loader2, Mail, Pencil, PlayCircle, Plus, UserMinus, UserX } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { createIdempotencyKey } from '@/api/idempotency';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { StatusBadge } from '@/components/status-badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { formatRelative } from '@/lib/format';
import {
  useAddAdmin,
  useCompanyAdmins,
  useUpdateAdmin,
  type PlatformAdmin,
  type UpdateAdminInput,
} from './platform-api';

type Action =
  | { kind: 'add' }
  | { kind: 'email'; admin: PlatformAdmin }
  | { kind: 'demote'; admin: PlatformAdmin }
  | { kind: 'deactivate'; admin: PlatformAdmin }
  | { kind: 'reactivate'; admin: PlatformAdmin };

/**
 * Administrateurs d'une entreprise : ajout par invitation, correction d'adresse tant que
 * l'invitation n'est pas acceptée, retrait ou désactivation. Jamais de suppression.
 */
export function CompanyAdmins({ companyId }: { companyId: string }) {
  const { t } = useTranslation();
  const admins = useCompanyAdmins(companyId);
  const update = useUpdateAdmin(companyId);
  const [action, setAction] = useState<Action | null>(null);
  const activeCount = (admins.data ?? []).filter((a) => a.is_active).length;
  const close = () => setAction(null);

  const patch = async (admin: PlatformAdmin, body: UpdateAdminInput, success: string) => {
    await update.mutateAsync({ userId: admin.id, body });
    toast.success(success);
  };

  return (
    <section className="space-y-3 rounded-md border border-border p-3">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-semibold">{t('platform.admins.title')}</h3>
        <Button size="sm" variant="outline" onClick={() => setAction({ kind: 'add' })}>
          <Plus aria-hidden />
          {t('platform.admins.add')}
        </Button>
      </div>

      {admins.isPending ? (
        <p className="text-sm text-muted-foreground">{t('platform.admins.loading')}</p>
      ) : admins.isError ? (
        <FormError message={errorMessage(admins.error, t)} />
      ) : (
        <ul className="divide-y divide-border">
          {admins.data.map((admin) => {
            const last = admin.is_active && activeCount <= 1;
            return (
              <li key={admin.id} className="space-y-2 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="text-sm font-medium">{admin.name}</p>
                  {!admin.is_active ? (
                    <StatusBadge tone="danger">{t('platform.admins.inactive')}</StatusBadge>
                  ) : admin.invitation_pending ? (
                    <StatusBadge tone="warning">{t('platform.invitationPending')}</StatusBadge>
                  ) : null}
                </div>
                <p className="truncate text-sm text-muted-foreground">{admin.email}</p>
                <p className="text-xs text-muted-foreground">
                  {admin.last_login_at
                    ? t('platform.admins.lastLogin', { when: formatRelative(admin.last_login_at) })
                    : t('platform.admins.neverLogged')}
                </p>
                <div className="flex flex-wrap gap-2">
                  {admin.invitation_pending && admin.is_active ? (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAction({ kind: 'email', admin })}
                    >
                      <Pencil aria-hidden />
                      {t('platform.admins.fixEmail')}
                    </Button>
                  ) : null}
                  {admin.is_active ? (
                    <>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={last}
                        title={last ? t('platform.admins.lastAdmin') : undefined}
                        onClick={() => setAction({ kind: 'demote', admin })}
                      >
                        <UserMinus aria-hidden />
                        {t('platform.admins.demote')}
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={last}
                        title={last ? t('platform.admins.lastAdmin') : undefined}
                        onClick={() => setAction({ kind: 'deactivate', admin })}
                      >
                        <UserX aria-hidden />
                        {t('platform.admins.deactivate')}
                      </Button>
                    </>
                  ) : (
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setAction({ kind: 'reactivate', admin })}
                    >
                      <PlayCircle aria-hidden />
                      {t('platform.admins.reactivate')}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {activeCount === 1 ? (
        <p className="text-xs text-muted-foreground">{t('platform.admins.lastAdmin')}</p>
      ) : null}
      <p className="text-xs text-muted-foreground">{t('platform.admins.traceHint')}</p>

      <Dialog
        open={action?.kind === 'add' || action?.kind === 'email'}
        onOpenChange={(open) => (open ? null : close())}
      >
        <DialogContent className="sm:max-w-md">
          {action?.kind === 'add' ? (
            <AdminForm companyId={companyId} onDone={close} />
          ) : action?.kind === 'email' ? (
            <AdminForm companyId={companyId} admin={action.admin} onDone={close} />
          ) : null}
        </DialogContent>
      </Dialog>

      <Dialog open={action?.kind === 'demote'} onOpenChange={(open) => (open ? null : close())}>
        <DialogContent className="sm:max-w-md">
          {action?.kind === 'demote' ? (
            <DemoteForm
              admin={action.admin}
              onCancel={close}
              onSubmit={async (role) => {
                await patch(
                  action.admin,
                  { role },
                  t('platform.admins.demoted', {
                    name: action.admin.name,
                    role: t(`roles.${role}`),
                  }),
                );
                close();
              }}
            />
          ) : null}
        </DialogContent>
      </Dialog>

      <ConfirmDialog
        open={action?.kind === 'deactivate'}
        onOpenChange={(open) => (open ? null : close())}
        title={t('platform.admins.deactivateTitle', {
          name: action?.kind === 'deactivate' ? action.admin.name : '',
        })}
        description={t('platform.admins.deactivateDescription')}
        confirmLabel={t('platform.admins.deactivate')}
        tone="destructive"
        onConfirm={() =>
          action?.kind === 'deactivate'
            ? patch(
                action.admin,
                { is_active: false },
                t('platform.admins.deactivated', { name: action.admin.name }),
              )
            : undefined
        }
      />
      <ConfirmDialog
        open={action?.kind === 'reactivate'}
        onOpenChange={(open) => (open ? null : close())}
        title={t('platform.admins.reactivateTitle', {
          name: action?.kind === 'reactivate' ? action.admin.name : '',
        })}
        description={t('platform.admins.reactivateDescription')}
        confirmLabel={t('platform.admins.reactivate')}
        onConfirm={() =>
          action?.kind === 'reactivate'
            ? patch(
                action.admin,
                { is_active: true },
                t('platform.admins.reactivated', { name: action.admin.name }),
              )
            : undefined
        }
      />
    </section>
  );
}

/** Ajout (nom + e-mail) ou correction de l'adresse d'un admin qui n'a pas encore accepté. */
function AdminForm({
  companyId,
  admin,
  onDone,
}: {
  companyId: string;
  admin?: PlatformAdmin;
  onDone: () => void;
}) {
  const { t } = useTranslation();
  const add = useAddAdmin(companyId);
  const update = useUpdateAdmin(companyId);
  const [key] = useState(createIdempotencyKey);
  const [formError, setFormError] = useState<string | null>(null);

  const schema = z.object({
    name: admin
      ? z.string()
      : z
          .string()
          .trim()
          .min(1, t('forms.required'))
          .max(100, t('forms.tooLong', { max: 100 })),
    email: z.email(t('forms.invalidEmail')).max(254),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name: admin?.name ?? '', email: admin?.email ?? '' },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async ({ name, email }) => {
    setFormError(null);
    try {
      if (admin) {
        const next = await update.mutateAsync({ userId: admin.id, body: { email } });
        toast.success(t('platform.admins.invitationSent', { email: next.email }));
      } else {
        const created = await add.mutateAsync({ key, body: { name, email } });
        toast.success(t('platform.admins.added', { name: created.name, email: created.email }));
      }
      onDone();
    } catch (error) {
      if (isApiError(error) && error.is('DUPLICATE_RESOURCE')) {
        form.setError('email', { type: 'server', message: t('platform.form.emailTaken') });
      } else {
        setFormError(applyApiErrorToForm(form, error, t));
      }
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {admin
            ? t('platform.admins.fixEmailTitle', { name: admin.name })
            : t('platform.admins.addTitle')}
        </DialogTitle>
        <DialogDescription>
          {admin ? t('platform.admins.fixEmailHelp') : t('platform.admins.addHelp')}
        </DialogDescription>
      </DialogHeader>
      {admin ? null : (
        <Field label={t('platform.fields.adminName')} error={errors.name?.message} required>
          {(control) => <Input {...control} {...form.register('name')} maxLength={100} />}
        </Field>
      )}
      <Field label={t('platform.fields.adminEmail')} error={errors.email?.message} required>
        {(control) => (
          <Input
            {...control}
            {...form.register('email')}
            type="email"
            autoComplete="off"
            maxLength={254}
          />
        )}
      </Field>
      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onDone}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : <Mail aria-hidden />}
          {admin ? t('platform.admins.fixEmailSubmit') : t('platform.admins.addSubmit')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Retirer des administrateurs : le compte reste dans l'entreprise avec un autre rôle. */
function DemoteForm({
  admin,
  onCancel,
  onSubmit,
}: {
  admin: PlatformAdmin;
  onCancel: () => void;
  onSubmit: (role: 'manager' | 'collaborator') => Promise<void>;
}) {
  const { t } = useTranslation();
  const [role, setRole] = useState<'manager' | 'collaborator'>('manager');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setPending(true);
    setError(null);
    try {
      await onSubmit(role);
    } catch (e) {
      setError(errorMessage(e, t));
    } finally {
      setPending(false);
    }
  };

  return (
    <div className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('platform.admins.demoteTitle', { name: admin.name })}</DialogTitle>
        <DialogDescription>{t('platform.admins.demoteHelp')}</DialogDescription>
      </DialogHeader>
      <Field label={t('platform.admins.newRole')}>
        {(control) => (
          <Select value={role} onValueChange={(v) => setRole(v as typeof role)}>
            <SelectTrigger {...control} className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="manager">{t('roles.manager')}</SelectItem>
              <SelectItem value="collaborator">{t('roles.collaborator')}</SelectItem>
            </SelectContent>
          </Select>
        )}
      </Field>
      <FormError message={error} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>
          {t('actions.cancel')}
        </Button>
        <Button type="button" disabled={pending} onClick={() => void submit()}>
          {pending ? <Loader2 className="animate-spin" aria-hidden /> : <UserMinus aria-hidden />}
          {t('platform.admins.demote')}
        </Button>
      </DialogFooter>
    </div>
  );
}
