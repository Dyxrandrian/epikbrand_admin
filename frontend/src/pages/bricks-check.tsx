import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { ApiError } from '@/api/api-error';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { isValidAmount, MoneyField } from '@/components/forms/money-field';
import { Page } from '@/components/page';
import { ClientPicker, ProjectPicker, UserPicker } from '@/components/pickers/pickers';
import { Button } from '@/components/ui/button';

/** Réponse 422 telle que le backend l'enverrait : deux champs connus, un champ inconnu du formulaire. */
const SIMULATED_422 = {
  statusCode: 422,
  error: {
    code: 'VALIDATION_FAILED',
    message: 'Certaines informations sont invalides.',
    details: [
      { field: 'client_id', reason: 'not_found', message: 'Ce client est introuvable.' },
      { field: 'amount', reason: 'min', message: 'Le montant doit être positif.' },
      { field: 'currency', reason: 'invalid', message: 'Devise non prise en charge.' },
    ],
  },
};

/** Page de développement : sélecteurs, champs de montant et de date, erreurs par champ, confirmation. */
export function BricksCheckPage() {
  const { t } = useTranslation();
  const [formError, setFormError] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);

  const schema = z.object({
    assignee_id: z.string().nullable(),
    client_id: z.string().nullable(),
    project_id: z.string().nullable(),
    amount: z.string().refine(isValidAmount, t('bricks.invalidAmount')),
    due_date: z.string(),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      assignee_id: null,
      client_id: null,
      project_id: null,
      amount: '',
      due_date: '',
    },
  });
  const { errors } = form.formState;

  const onSubmit = form.handleSubmit(() => {
    setFormError(null);
    const response = new Response(null, { status: 422 });
    setFormError(applyApiErrorToForm(form, ApiError.fromResponse(response, SIMULATED_422), t));
  });

  return (
    <Page title={t('bricks.title')} description={t('bricks.intro')}>
      <form
        onSubmit={onSubmit}
        noValidate
        className="max-w-lg space-y-4 rounded-lg border border-border bg-card p-5"
      >
        <Controller
          control={form.control}
          name="assignee_id"
          render={({ field }) => (
            <Field label={t('bricks.user')} error={errors.assignee_id?.message}>
              {(control) => (
                <UserPicker {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="client_id"
          render={({ field }) => (
            <Field label={t('bricks.client')} error={errors.client_id?.message}>
              {(control) => (
                <ClientPicker {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="project_id"
          render={({ field }) => (
            <Field label={t('bricks.project')} error={errors.project_id?.message}>
              {(control) => (
                <ProjectPicker {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="amount"
          render={({ field }) => (
            <Field
              label={t('bricks.amount')}
              error={errors.amount?.message}
              description={t('bricks.amountHint')}
            >
              {(control) => (
                <MoneyField
                  {...control}
                  value={field.value}
                  onChange={field.onChange}
                  onBlur={field.onBlur}
                />
              )}
            </Field>
          )}
        />
        <Controller
          control={form.control}
          name="due_date"
          render={({ field }) => (
            <Field label={t('bricks.date')} error={errors.due_date?.message}>
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
        <FormError message={formError} />
        <div className="flex flex-wrap gap-2">
          <Button type="submit">{t('bricks.submit')}</Button>
          <Button type="button" variant="outline" onClick={() => setConfirmOpen(true)}>
            {t('bricks.confirm')}
          </Button>
        </div>
      </form>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone="destructive"
        title={t('bricks.confirmTitle')}
        description={t('bricks.confirmDescription')}
        confirmLabel={t('bricks.confirmAction')}
        onConfirm={() => new Promise((resolve) => window.setTimeout(resolve, 800))}
      />
    </Page>
  );
}
