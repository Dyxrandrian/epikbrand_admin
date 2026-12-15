import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Link, useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { AlertTriangle } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, PHONE_PATTERN, toNullable } from '@/components/forms/form-values';
import { Badge } from '@/components/ui/badge';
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
import { Textarea } from '@/components/ui/textarea';
import {
  clientKeys,
  readDuplicates,
  useCreateClient,
  useUpdateClient,
  type Client,
  type ClientDuplicate,
  type CreateClientInput,
} from './clients-api';

type ClientFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & ({ mode: 'create'; client?: undefined } | { mode: 'edit'; client: Client });

/** Création (avec contrôle des doublons) ou modification d'un client (admin, manager). */
export function ClientFormDialog(props: ClientFormDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {props.open ? <ClientForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ClientForm(props: ClientFormDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useCreateClient();
  const update = useUpdateClient();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  /** Clients semblables signalés par le serveur ; la saisie attend une décision. */
  const [duplicates, setDuplicates] = useState<{
    items: ClientDuplicate[];
    body: CreateClientInput;
  } | null>(null);
  const editing = props.mode === 'edit';

  const text = (max: number) => z.string().max(max, t('forms.tooLong', { max }));
  const schema = z.object({
    company_name: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(100, t('forms.tooLong', { max: 100 })),
    contact_name: text(100),
    email: z
      .string()
      .trim()
      .max(150, t('forms.tooLong', { max: 150 }))
      .refine(
        (value) => value === '' || z.email().safeParse(value).success,
        t('forms.invalidEmail'),
      ),
    phone: z
      .string()
      .trim()
      .refine((value) => value === '' || PHONE_PATTERN.test(value), t('forms.invalidPhone')),
    nif: text(50),
    stat: text(50),
    address: text(500),
  });
  type Values = z.infer<typeof schema>;

  const source = editing ? props.client : undefined;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      company_name: source?.company_name ?? '',
      contact_name: fromNullable(source?.contact_name),
      email: fromNullable(source?.email),
      phone: fromNullable(source?.phone),
      nif: fromNullable(source?.nif),
      stat: fromNullable(source?.stat),
      address: fromNullable(source?.address),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const created = (client: Client) => {
    toast.success(t('clients.form.created', { name: client.company_name ?? '' }));
    props.onOpenChange(false);
    if (client.id) void navigate({ to: '/clients/$clientId', params: { clientId: client.id } });
  };

  const forceCreate = async () => {
    if (!duplicates) return;
    setFormError(null);
    try {
      created(await create.mutateAsync({ body: duplicates.body, force: true }));
    } catch (error) {
      setDuplicates(null);
      setFormError(applyApiErrorToForm(form, error, t));
    }
  };

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setConflict(false);
    const body = {
      company_name: values.company_name.trim(),
      contact_name: toNullable(values.contact_name),
      email: toNullable(values.email),
      phone: toNullable(values.phone),
      nif: toNullable(values.nif),
      stat: toNullable(values.stat),
      address: toNullable(values.address),
    };
    try {
      if (props.mode === 'edit') {
        const id = props.client.id ?? '';
        await update.mutateAsync({ id, body: { ...body, version: props.client.version ?? 1 } });
        toast.success(t('clients.form.updated', { name: body.company_name }));
        props.onOpenChange(false);
      } else {
        created(await create.mutateAsync({ body }));
      }
    } catch (error) {
      const found = readDuplicates(error);
      if (found) {
        setDuplicates({ items: found, body });
        return;
      }
      if (isApiError(error) && error.is('VERSION_CONFLICT')) {
        setConflict(true);
        return;
      }
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  /** Modification concurrente : on relit la fiche, la saisie en cours est perdue. */
  const reload = () => {
    if (props.mode !== 'edit' || !props.client.id) return;
    void queryClient.invalidateQueries({ queryKey: clientKeys.detail(props.client.id) });
    props.onOpenChange(false);
  };

  if (duplicates) {
    return (
      <div className="space-y-4">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <AlertTriangle className="size-5 text-destructive" aria-hidden />
            {t('clients.duplicates.title')}
          </DialogTitle>
          <DialogDescription>
            {t('clients.duplicates.description', { name: duplicates.body.company_name })}
          </DialogDescription>
        </DialogHeader>
        <ul className="divide-y divide-border rounded-md border border-border">
          {duplicates.items.map((duplicate) => (
            <li key={duplicate.id} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <Link
                  to="/clients/$clientId"
                  params={{ clientId: duplicate.id }}
                  onClick={() => props.onOpenChange(false)}
                  className="block truncate text-sm font-medium text-foreground hover:underline"
                >
                  {duplicate.company_name}
                </Link>
                {duplicate.email ? (
                  <p className="truncate text-xs text-muted-foreground">{duplicate.email}</p>
                ) : null}
              </div>
              {duplicate.archived ? (
                <Badge variant="outline">{t('clients.archivedBadge')}</Badge>
              ) : null}
            </li>
          ))}
        </ul>
        <FormError message={formError} />
        <DialogFooter>
          <Button
            type="button"
            variant="outline"
            disabled={create.isPending}
            onClick={() => setDuplicates(null)}
          >
            {t('clients.duplicates.back')}
          </Button>
          <Button type="button" disabled={create.isPending} onClick={() => void forceCreate()}>
            {create.isPending ? t('actions.working') : t('clients.duplicates.createAnyway')}
          </Button>
        </DialogFooter>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {editing
            ? t('clients.form.editTitle', { name: props.client.company_name ?? '' })
            : t('clients.form.createTitle')}
        </DialogTitle>
        <DialogDescription>{t('clients.form.description')}</DialogDescription>
      </DialogHeader>

      {conflict ? (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{t('clients.form.conflict')}</p>
          <Button type="button" size="sm" variant="outline" onClick={reload}>
            {t('clients.form.reload')}
          </Button>
        </div>
      ) : null}

      <Field label={t('clients.fields.companyName')} error={errors.company_name?.message} required>
        {(control) => <Input {...control} autoComplete="off" {...form.register('company_name')} />}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('clients.fields.contactName')} error={errors.contact_name?.message}>
          {(control) => (
            <Input {...control} autoComplete="off" {...form.register('contact_name')} />
          )}
        </Field>
        <Field label={t('clients.fields.phone')} error={errors.phone?.message}>
          {(control) => <Input {...control} type="tel" {...form.register('phone')} />}
        </Field>
      </div>
      <Field label={t('clients.fields.email')} error={errors.email?.message}>
        {(control) => (
          <Input {...control} type="email" autoComplete="off" {...form.register('email')} />
        )}
      </Field>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={t('clients.fields.nif')} error={errors.nif?.message}>
          {(control) => <Input {...control} {...form.register('nif')} />}
        </Field>
        <Field label={t('clients.fields.stat')} error={errors.stat?.message}>
          {(control) => <Input {...control} {...form.register('stat')} />}
        </Field>
      </div>
      <Field label={t('clients.fields.address')} error={errors.address?.message}>
        {(control) => <Textarea {...control} rows={2} {...form.register('address')} />}
      </Field>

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
              : t('clients.form.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
