import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useQueryClient } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isRole } from '@/api/permissions';
import { DetailList } from '@/components/data/preview-panel';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, PHONE_PATTERN, toNullable } from '@/components/forms/form-values';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { reloadProfile, useAuthStore } from '@/features/auth';
import { ImageUpload } from '@/features/files';
import { initials } from '@/lib/initials';
import { formatDate } from '@/lib/format';
import { useUpdateProfile } from './profile-api';

export function ProfilePage() {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  const queryClient = useQueryClient();

  if (!profile) return null;

  const role = profile.role;
  const items = [
    { label: t('profile.fields.email'), value: profile.email },
    { label: t('profile.fields.role'), value: isRole(role) ? t(`roles.${role}` as const) : role },
    { label: t('profile.fields.jobTitle'), value: profile.job_title },
    { label: t('profile.fields.matricule'), value: profile.matricule },
    {
      label: t('profile.fields.createdAt'),
      value: profile.created_at ? formatDate(profile.created_at) : undefined,
    },
  ].filter((item) => item.value !== undefined && item.value !== null && item.value !== '');

  return (
    <Page title={t('profile.title')} description={t('profile.description')}>
      <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
        <div className="space-y-6">
          <Section title={t('profile.avatar')}>
            <ImageUpload
              purpose="avatar"
              currentPath={profile.avatar_url}
              fallback={initials(profile.name)}
              onChanged={async () => {
                await reloadProfile();
                // L'avatar apparaît aussi dans les listes et les sélecteurs de personne.
                void queryClient.invalidateQueries({ queryKey: ['users'] });
                void queryClient.invalidateQueries({ queryKey: ['picker', 'users'] });
              }}
            />
          </Section>
          <Section title={t('profile.identity')}>
            <ProfileForm
              key={profile.id}
              name={profile.name ?? ''}
              phone={profile.phone}
              address={profile.address}
            />
          </Section>
        </div>
        <div className="space-y-6">
          <Section title={t('profile.account')} description={t('profile.accountHint')}>
            <DetailList items={items} />
          </Section>
          <Section title={t('profile.security')}>
            <Button variant="outline" asChild>
              <Link to="/account/security">{t('profile.securityLink')}</Link>
            </Button>
          </Section>
        </div>
      </div>
    </Page>
  );
}

function ProfileForm({
  name,
  phone,
  address,
}: {
  name: string;
  phone: string | null | undefined;
  address: string | null | undefined;
}) {
  const { t } = useTranslation();
  const update = useUpdateProfile();
  const [formError, setFormError] = useState<string | null>(null);

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(100, t('forms.tooLong', { max: 100 })),
    phone: z
      .string()
      .trim()
      .refine((value) => value === '' || PHONE_PATTERN.test(value), t('forms.invalidPhone')),
    address: z.string().max(500, t('forms.tooLong', { max: 500 })),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: { name, phone: fromNullable(phone), address: fromNullable(address) },
  });
  const { errors, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await update.mutateAsync({
        name: values.name.trim(),
        phone: toNullable(values.phone),
        address: toNullable(values.address),
      });
      form.reset({
        name: saved.name ?? '',
        phone: fromNullable(saved.phone),
        address: fromNullable(saved.address),
      });
      toast.success(t('profile.saved'));
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <Field label={t('profile.fields.name')} error={errors.name?.message} required>
        {(control) => <Input {...control} autoComplete="name" {...form.register('name')} />}
      </Field>
      <Field label={t('profile.fields.phone')} error={errors.phone?.message}>
        {(control) => (
          <Input {...control} type="tel" autoComplete="tel" {...form.register('phone')} />
        )}
      </Field>
      <Field label={t('profile.fields.address')} error={errors.address?.message}>
        {(control) => <Textarea {...control} rows={3} {...form.register('address')} />}
      </Field>
      <FormError message={formError} />
      <div className="flex justify-end">
        <Button type="submit" disabled={!isDirty || form.formState.isSubmitting}>
          {form.formState.isSubmitting ? t('actions.working') : t('actions.save')}
        </Button>
      </div>
    </form>
  );
}
