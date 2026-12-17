import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, PHONE_PATTERN, toNullable } from '@/components/forms/form-values';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { useCan } from '@/features/auth';
import { ImageUpload } from '@/features/files';
import { formatBytes, formatNumber, formatPercent } from '@/lib/format';
import { initials } from '@/lib/initials';
import { loadWorkspace } from '@/features/workspace';
import { BrandColorBlock } from './brand-color-block';
import {
  useCompany,
  useCompanySettings,
  useCompanyUsage,
  useUpdateCompany,
  useUpdateCompanySettings,
  type CompanyProfile,
  type CompanySettings,
} from './company-api';

export function CompanyPage() {
  const { t } = useTranslation();
  const company = useCompany();
  const canEdit = useCan('PATCH /company');
  const canSeeUsage = useCan('GET /company/usage');

  return (
    <Page title={t('company.title')} description={t('company.description')}>
      {company.isPending ? <LoadingState rows={8} /> : null}
      {company.isError ? (
        <ErrorState error={company.error} onRetry={() => void company.refetch()} />
      ) : null}
      {company.isSuccess ? (
        <div className="grid gap-6 lg:grid-cols-[2fr_1fr]">
          <div className="space-y-6">
            <Section title={t('company.profile')}>
              <CompanyForm key={company.data.id} company={company.data} disabled={!canEdit} />
            </Section>
          </div>
          <div className="space-y-6">
            <Section title={t('company.logo')} description={t('company.logoHint')}>
              <ImageUpload
                purpose="logo"
                currentPath={company.data.logo_url}
                fallback={initials(company.data.name)}
                disabled={!canEdit}
                onChanged={() => {
                  void company.refetch();
                  void loadWorkspace();
                }}
              />
            </Section>
            <Section title={t('company.brand.title')} description={t('company.brand.hint')}>
              <BrandColorBlock
                key={company.data.brand_color ?? 'default'}
                value={company.data.brand_color}
                disabled={!canEdit}
              />
            </Section>
            <Section title={t('company.cover')} description={t('company.coverHint')}>
              <ImageUpload
                purpose="cover"
                currentPath={company.data.cover_url}
                fallback=""
                disabled={!canEdit}
                onChanged={() => company.refetch()}
              />
            </Section>
            <Section title={t('company.settings')} description={t('company.settingsHint')}>
              <SettingsBlock disabled={!canEdit} />
            </Section>
            {canSeeUsage ? (
              <Section title={t('company.usage.title')}>
                <UsageBlock />
              </Section>
            ) : null}
          </div>
        </div>
      ) : null}
    </Page>
  );
}

/* ---------- Profil ---------- */

const PROFILE_FIELDS = [
  'bio',
  'website_url',
  'address',
  'phone',
  'tax_info',
  'nif',
  'stat',
  'rcs',
] as const;
type ProfileField = (typeof PROFILE_FIELDS)[number];

function CompanyForm({ company, disabled }: { company: CompanyProfile; disabled: boolean }) {
  const { t } = useTranslation();
  const update = useUpdateCompany();
  const [formError, setFormError] = useState<string | null>(null);

  const text = (max: number) => z.string().max(max, t('forms.tooLong', { max }));
  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(100, t('forms.tooLong', { max: 100 })),
    bio: text(5000),
    website_url: text(255),
    address: text(500),
    phone: z
      .string()
      .trim()
      .refine((value) => value === '' || PHONE_PATTERN.test(value), t('forms.invalidPhone')),
    tax_info: text(100),
    nif: text(50),
    stat: text(50),
    rcs: text(50),
  });
  type Values = z.infer<typeof schema>;

  const toValues = (source: CompanyProfile): Values => ({
    name: source.name ?? '',
    bio: fromNullable(source.bio),
    website_url: fromNullable(source.website_url),
    address: fromNullable(source.address),
    phone: fromNullable(source.phone),
    tax_info: fromNullable(source.tax_info),
    nif: fromNullable(source.nif),
    stat: fromNullable(source.stat),
    rcs: fromNullable(source.rcs),
  });

  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: toValues(company) });
  const { errors, isDirty, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body: Record<ProfileField, string | null> & { name: string } = {
      name: values.name.trim(),
      bio: null,
      website_url: null,
      address: null,
      phone: null,
      tax_info: null,
      nif: null,
      stat: null,
      rcs: null,
    };
    for (const field of PROFILE_FIELDS) body[field] = toNullable(values[field]);
    try {
      form.reset(toValues(await update.mutateAsync(body)));
      toast.success(t('company.saved'));
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <fieldset disabled={disabled} className="space-y-4">
        <Field label={t('company.fields.name')} error={errors.name?.message} required>
          {(control) => (
            <Input {...control} autoComplete="organization" {...form.register('name')} />
          )}
        </Field>
        <Field label={t('company.fields.bio')} error={errors.bio?.message}>
          {(control) => <Textarea {...control} rows={4} {...form.register('bio')} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('company.fields.website')} error={errors.website_url?.message}>
            {(control) => (
              <Input
                {...control}
                type="url"
                inputMode="url"
                placeholder="https://"
                {...form.register('website_url')}
              />
            )}
          </Field>
          <Field label={t('company.fields.phone')} error={errors.phone?.message}>
            {(control) => <Input {...control} type="tel" {...form.register('phone')} />}
          </Field>
        </div>
        <Field label={t('company.fields.address')} error={errors.address?.message}>
          {(control) => <Textarea {...control} rows={2} {...form.register('address')} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('company.fields.nif')} error={errors.nif?.message}>
            {(control) => <Input {...control} {...form.register('nif')} />}
          </Field>
          <Field label={t('company.fields.stat')} error={errors.stat?.message}>
            {(control) => <Input {...control} {...form.register('stat')} />}
          </Field>
          <Field label={t('company.fields.rcs')} error={errors.rcs?.message}>
            {(control) => <Input {...control} {...form.register('rcs')} />}
          </Field>
          <Field label={t('company.fields.taxInfo')} error={errors.tax_info?.message}>
            {(control) => <Input {...control} {...form.register('tax_info')} />}
          </Field>
        </div>
      </fieldset>
      <FormError message={formError} />
      {disabled ? null : (
        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? t('actions.working') : t('actions.save')}
          </Button>
        </div>
      )}
    </form>
  );
}

/* ---------- Réglages ---------- */

function timeZones(): string[] {
  try {
    return Intl.supportedValuesOf('timeZone');
  } catch {
    return [];
  }
}

function SettingsBlock({ disabled }: { disabled: boolean }) {
  const settings = useCompanySettings();
  if (settings.isPending) return <LoadingState rows={3} />;
  if (settings.isError) {
    return <ErrorState error={settings.error} onRetry={() => void settings.refetch()} />;
  }
  return <SettingsForm settings={settings.data} disabled={disabled} />;
}

function SettingsForm({ settings, disabled }: { settings: CompanySettings; disabled: boolean }) {
  const { t } = useTranslation();
  const update = useUpdateCompanySettings();
  const [formError, setFormError] = useState<string | null>(null);
  const [zones] = useState(timeZones);

  const schema = z.object({
    default_currency: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{3}$/, t('company.invalidCurrency')),
    // Saisi en pourcentage (20), envoyé en taux (0.2).
    default_vat_rate: z
      .string()
      .trim()
      .refine((value) => {
        const number = Number(value.replace(',', '.'));
        return value !== '' && Number.isFinite(number) && number >= 0 && number <= 100;
      }, t('company.invalidVat')),
    timezone: z
      .string()
      .trim()
      .refine((value) => zones.length === 0 || zones.includes(value), t('company.invalidTimezone')),
  });
  type Values = z.infer<typeof schema>;

  const toValues = (source: CompanySettings): Values => ({
    default_currency: source.default_currency ?? '',
    default_vat_rate:
      source.default_vat_rate === null || source.default_vat_rate === undefined
        ? ''
        : String(Math.round(source.default_vat_rate * 10_000) / 100),
    timezone: source.timezone ?? '',
  });

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: toValues(settings),
  });
  const { errors, isDirty, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const saved = await update.mutateAsync({
        default_currency: values.default_currency,
        default_vat_rate:
          Math.round(Number(values.default_vat_rate.replace(',', '.')) * 100) / 10_000,
        timezone: values.timezone,
      });
      form.reset(toValues(saved));
      toast.success(t('company.settingsSaved'));
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <fieldset disabled={disabled} className="space-y-4">
        <Field
          label={t('company.fields.currency')}
          error={errors.default_currency?.message}
          description={t('company.currencyHint')}
        >
          {(control) => (
            <Input
              {...control}
              maxLength={3}
              className="uppercase"
              autoComplete="off"
              {...form.register('default_currency')}
            />
          )}
        </Field>
        <Field
          label={t('company.fields.vat')}
          error={errors.default_vat_rate?.message}
          description={
            settings.default_vat_rate !== null && settings.default_vat_rate !== undefined
              ? t('company.vatCurrent', { rate: formatPercent(settings.default_vat_rate) })
              : undefined
          }
        >
          {(control) => (
            <Input {...control} inputMode="decimal" {...form.register('default_vat_rate')} />
          )}
        </Field>
        <Field
          label={t('company.fields.timezone')}
          error={errors.timezone?.message}
          description={t('company.timezoneHint')}
        >
          {(control) => (
            <>
              <Input
                {...control}
                list={`${control.id}-zones`}
                autoComplete="off"
                {...form.register('timezone')}
              />
              <datalist id={`${control.id}-zones`}>
                {zones.map((zone) => (
                  <option key={zone} value={zone}>
                    {zone}
                  </option>
                ))}
              </datalist>
            </>
          )}
        </Field>
      </fieldset>
      <FormError message={formError} />
      {disabled ? null : (
        <div className="flex justify-end">
          <Button type="submit" disabled={!isDirty || isSubmitting}>
            {isSubmitting ? t('actions.working') : t('actions.save')}
          </Button>
        </div>
      )}
    </form>
  );
}

/* ---------- Utilisation ---------- */

function UsageBlock() {
  const { t } = useTranslation();
  const usage = useCompanyUsage(true);

  if (usage.isPending) return <LoadingState rows={2} />;
  if (usage.isError) {
    return <ErrorState error={usage.error} onRetry={() => void usage.refetch()} />;
  }

  const { storage_used_bytes, storage_quota_bytes, storage_used_percent } = usage.data;
  const percent =
    storage_used_percent ??
    (storage_quota_bytes ? ((storage_used_bytes ?? 0) / storage_quota_bytes) * 100 : null);
  const width = Math.min(100, Math.max(0, percent ?? 0));
  const tone = width >= 90 ? 'bg-destructive' : 'bg-primary';

  return (
    <div className="space-y-4 text-sm">
      <div className="space-y-2">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-muted-foreground">{t('company.usage.storage')}</span>
          <span className="font-medium text-foreground tabular-nums">
            {t('company.usage.storageValue', {
              used: formatBytes(storage_used_bytes),
              quota: formatBytes(storage_quota_bytes),
            })}
          </span>
        </div>
        <div className="h-2 overflow-hidden rounded-full bg-muted" aria-hidden>
          {/* Largeur calculée à partir des données : seule valeur de style en ligne. */}
          <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
        </div>
        {percent !== null ? (
          <p className="text-xs text-muted-foreground">
            {t('company.usage.percent', {
              percent: formatNumber(percent, { maximumFractionDigits: 1 }),
            })}
          </p>
        ) : null}
      </div>
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-muted-foreground">{t('company.usage.users')}</span>
        <span className="font-medium text-foreground tabular-nums">
          {t('company.usage.usersValue', {
            active: formatNumber(usage.data.active_users),
            total: formatNumber(usage.data.total_users),
          })}
        </span>
      </div>
    </div>
  );
}
