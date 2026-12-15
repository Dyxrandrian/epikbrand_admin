import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isRole, type Role } from '@/api/permissions';
import { ROLES } from '@/api/permissions.generated';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, toNullable } from '@/components/forms/form-values';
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
import { useInviteUser, useUpdateUser, type UserDetail } from './users-api';

type UserFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & ({ mode: 'invite'; user?: undefined } | { mode: 'edit'; user: UserDetail });

/** Inviter un collaborateur, ou modifier le rôle, le poste et le matricule d'un compte (admin). */
export function UserFormDialog(props: UserFormDialogProps) {
  const { open, onOpenChange } = props;
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {/* Le formulaire est recréé à chaque ouverture : il repart des valeurs du compte. */}
        {open ? <UserForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function UserForm(props: UserFormDialogProps) {
  const { t } = useTranslation();
  const invite = useInviteUser();
  const update = useUpdateUser();
  const [formError, setFormError] = useState<string | null>(null);
  const editing = props.mode === 'edit';

  const schema = z.object({
    name: z
      .string()
      .trim()
      .max(100, t('forms.tooLong', { max: 100 })),
    email: z
      .string()
      .trim()
      .max(254, t('forms.tooLong', { max: 254 })),
    role: z.enum(ROLES),
    job_title: z.string().max(100, t('forms.tooLong', { max: 100 })),
    matricule: z.string().max(50, t('forms.tooLong', { max: 50 })),
  });
  // Le nom et l'e-mail ne sont demandés qu'à l'invitation : ils appartiennent ensuite à la personne.
  const inviteSchema = schema.superRefine((values, ctx) => {
    if (editing) return;
    if (!values.name)
      ctx.addIssue({ code: 'custom', path: ['name'], message: t('forms.required') });
    if (!z.email().safeParse(values.email).success) {
      ctx.addIssue({ code: 'custom', path: ['email'], message: t('forms.invalidEmail') });
    }
  });
  type Values = z.infer<typeof schema>;

  const initialRole: Role = editing && isRole(props.user.role) ? props.user.role : 'collaborator';
  const form = useForm<Values>({
    resolver: zodResolver(inviteSchema),
    defaultValues: {
      name: editing ? (props.user.name ?? '') : '',
      email: editing ? (props.user.email ?? '') : '',
      role: initialRole,
      job_title: editing ? fromNullable(props.user.job_title) : '',
      matricule: editing ? fromNullable(props.user.matricule) : '',
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const common = {
      role: values.role,
      job_title: toNullable(values.job_title),
      matricule: toNullable(values.matricule),
    };
    try {
      if (props.mode === 'edit') {
        const id = props.user.id ?? '';
        await update.mutateAsync({ id, body: common });
        toast.success(t('users.form.updated', { name: props.user.name ?? '' }));
      } else {
        await invite.mutateAsync({ ...common, name: values.name, email: values.email });
        toast.success(t('users.form.invited', { email: values.email }));
      }
      props.onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {editing
            ? t('users.form.editTitle', { name: props.user.name ?? '' })
            : t('users.form.inviteTitle')}
        </DialogTitle>
        <DialogDescription>
          {editing ? t('users.form.editDescription') : t('users.form.inviteDescription')}
        </DialogDescription>
      </DialogHeader>

      {editing ? null : (
        <>
          <Field label={t('users.fields.name')} error={errors.name?.message} required>
            {(control) => <Input {...control} autoComplete="off" {...form.register('name')} />}
          </Field>
          <Field label={t('users.fields.email')} error={errors.email?.message} required>
            {(control) => (
              <Input {...control} type="email" autoComplete="off" {...form.register('email')} />
            )}
          </Field>
        </>
      )}
      <Controller
        control={form.control}
        name="role"
        render={({ field }) => (
          <Field
            label={t('users.fields.role')}
            error={errors.role?.message}
            description={t(`users.form.roleHint.${field.value}` as const)}
            required
          >
            {(control) => (
              <Select
                value={field.value}
                onValueChange={(value) => isRole(value) && field.onChange(value)}
              >
                <SelectTrigger {...control} className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {ROLES.map((role) => (
                    <SelectItem key={role} value={role}>
                      {t(`roles.${role}` as const)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          </Field>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('users.fields.jobTitle')} error={errors.job_title?.message}>
          {(control) => <Input {...control} {...form.register('job_title')} />}
        </Field>
        <Field label={t('users.fields.matricule')} error={errors.matricule?.message}>
          {(control) => <Input {...control} {...form.register('matricule')} />}
        </Field>
      </div>

      <FormError message={formError} />
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => props.onOpenChange(false)}
        >
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting || (editing && !isDirty)}>
          {isSubmitting
            ? t('actions.working')
            : editing
              ? t('actions.save')
              : t('users.form.sendInvitation')}
        </Button>
      </DialogFooter>
    </form>
  );
}
