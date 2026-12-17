import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { createIdempotencyKey } from '@/api/idempotency';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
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
import { useDebouncedValue } from '@/lib/use-debounced-value';
import {
  companyHost,
  slugify,
  SLUG_PATTERN,
  useCreateCompany,
  useSlugAvailability,
  type PlatformCompany,
} from './platform-api';

/** Nouvelle entreprise : son identifiant (futur sous-domaine) et l'invitation de son premier admin. */
export function CreateCompanyDialog({
  open,
  onOpenChange,
  onCreated,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onCreated: (company: PlatformCompany) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {open ? <CreateCompanyForm onOpenChange={onOpenChange} onCreated={onCreated} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function CreateCompanyForm({
  onOpenChange,
  onCreated,
}: {
  onOpenChange: (open: boolean) => void;
  onCreated: (company: PlatformCompany) => void;
}) {
  const { t } = useTranslation();
  const create = useCreateCompany();
  const [key] = useState(createIdempotencyKey);
  const [slugTouched, setSlugTouched] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const schema = z.object({
    name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(100, t('forms.tooLong', { max: 100 })),
    slug: z
      .string()
      .trim()
      .regex(SLUG_PATTERN, t('platform.form.slugRule'))
      .refine((value) => !value.includes('--'), t('platform.form.slugRule')),
    admin_name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(100, t('forms.tooLong', { max: 100 })),
    admin_email: z.email(t('forms.invalidEmail')).max(254),
    default_currency: z
      .string()
      .trim()
      .regex(/^[A-Za-z]{3}$/, t('platform.form.currencyRule')),
    timezone: z.string().trim().min(1, t('forms.required')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: '',
      slug: '',
      admin_name: '',
      admin_email: '',
      default_currency: 'MGA',
      timezone: 'Indian/Antananarivo',
    },
  });
  const { errors, isSubmitting } = form.formState;
  const slug = useWatch({ control: form.control, name: 'slug' });
  const debounced = useDebouncedValue(slug.trim(), 300);
  const availability = useSlugAvailability(debounced);

  const nameField = form.register('name');
  const slugField = form.register('slug');

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const company = await create.mutateAsync({
        key,
        body: { ...values, default_currency: values.default_currency.toUpperCase() },
      });
      toast.success(t('platform.form.created', { name: company.name, email: values.admin_email }));
      onOpenChange(false);
      onCreated(company);
    } catch (error) {
      if (isApiError(error) && error.is('SLUG_UNAVAILABLE')) {
        form.setError('slug', { type: 'server', message: error.message });
      } else if (isApiError(error) && error.is('DUPLICATE_RESOURCE')) {
        form.setError('admin_email', { type: 'server', message: t('platform.form.emailTaken') });
      } else {
        setFormError(applyApiErrorToForm(form, error, t));
      }
    }
  });

  const status =
    !SLUG_PATTERN.test(slug) || debounced !== slug.trim()
      ? null
      : availability.isFetching
        ? 'checking'
        : availability.data?.available
          ? 'free'
          : availability.data
            ? 'taken'
            : null;

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('platform.form.title')}</DialogTitle>
        <DialogDescription>{t('platform.form.description')}</DialogDescription>
      </DialogHeader>

      <Field label={t('platform.fields.name')} error={errors.name?.message} required>
        {(control) => (
          <Input
            {...control}
            {...nameField}
            ref={(el) => {
              nameField.ref(el);
              el?.focus();
            }}
            maxLength={100}
            onChange={(event) => {
              void nameField.onChange(event);
              if (!slugTouched) {
                form.setValue('slug', slugify(event.target.value), { shouldValidate: false });
              }
            }}
          />
        )}
      </Field>

      <Field
        label={t('platform.fields.slug')}
        error={errors.slug?.message}
        description={t('platform.form.slugHint', { host: companyHost(slug || 'votre-entreprise') })}
        required
      >
        {(control) => (
          <div className="space-y-1.5">
            <Input
              {...control}
              {...slugField}
              maxLength={40}
              autoComplete="off"
              spellCheck={false}
              className="font-mono"
              onChange={(event) => {
                setSlugTouched(true);
                event.target.value = event.target.value.toLowerCase();
                void slugField.onChange(event);
              }}
            />
            {status ? (
              <p
                aria-live="polite"
                className="flex items-center gap-1.5 text-xs text-muted-foreground"
              >
                {status === 'checking' ? (
                  <Loader2 className="size-3.5 animate-spin" aria-hidden />
                ) : status === 'free' ? (
                  <CheckCircle2 className="size-3.5 text-[var(--status-good)]" aria-hidden />
                ) : (
                  <XCircle className="size-3.5 text-destructive" aria-hidden />
                )}
                {status === 'checking'
                  ? t('platform.form.checking')
                  : status === 'free'
                    ? t('platform.form.free')
                    : (availability.data?.message ?? t('platform.form.taken'))}
                {status === 'taken' && availability.data?.suggestion ? (
                  <Button
                    type="button"
                    variant="link"
                    size="sm"
                    className="h-auto p-0 text-xs"
                    onClick={() =>
                      form.setValue('slug', availability.data?.suggestion ?? '', {
                        shouldValidate: true,
                      })
                    }
                  >
                    {t('platform.form.useSuggestion', { slug: availability.data.suggestion })}
                  </Button>
                ) : null}
              </p>
            ) : null}
          </div>
        )}
      </Field>

      <fieldset className="space-y-3 rounded-md border border-border p-3">
        <legend className="px-1 text-sm font-medium">{t('platform.form.firstAdmin')}</legend>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label={t('platform.fields.adminName')} error={errors.admin_name?.message} required>
            {(control) => <Input {...control} {...form.register('admin_name')} maxLength={100} />}
          </Field>
          <Field
            label={t('platform.fields.adminEmail')}
            error={errors.admin_email?.message}
            required
          >
            {(control) => (
              <Input
                {...control}
                {...form.register('admin_email')}
                type="email"
                autoComplete="off"
                maxLength={254}
              />
            )}
          </Field>
        </div>
        <p className="text-xs text-muted-foreground">{t('platform.form.inviteHint')}</p>
      </fieldset>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label={t('platform.fields.currency')} error={errors.default_currency?.message}>
          {(control) => (
            <Input
              {...control}
              {...form.register('default_currency')}
              maxLength={3}
              className="uppercase"
            />
          )}
        </Field>
        <Field label={t('platform.fields.timezone')} error={errors.timezone?.message}>
          {(control) => <Input {...control} {...form.register('timezone')} maxLength={50} />}
        </Field>
      </div>

      <FormError message={formError} />
      <DialogFooter>
        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting || status === 'taken'}>
          {isSubmitting ? <Loader2 className="animate-spin" aria-hidden /> : null}
          {isSubmitting ? t('platform.form.creating') : t('platform.form.submit')}
        </Button>
      </DialogFooter>
    </form>
  );
}
