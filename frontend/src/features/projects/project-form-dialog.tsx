import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { useQueryClient } from '@tanstack/react-query';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { isApiError } from '@/api/api-error';
import { DateField } from '@/components/forms/date-field';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { fromNullable, toNullable } from '@/components/forms/form-values';
import { isValidAmount, MoneyField } from '@/components/forms/money-field';
import { ClientPicker } from '@/components/pickers/pickers';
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
import { Textarea } from '@/components/ui/textarea';
import { fromCents, toCents } from '@/lib/money';
import { projectKeys, useCreateProject, useUpdateProject, type Project } from './projects-api';

/** Un nouveau projet n'a pas de tâche : il démarre en attente ou en cours (CreateProjectDto). */
const START_STATUSES = ['pending', 'ongoing'] as const;
type StartStatus = (typeof START_STATUSES)[number];
const isStartStatus = (value: string): value is StartStatus =>
  (START_STATUSES as readonly string[]).includes(value);

type ProjectFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
} & (
  | { mode: 'create'; project?: undefined; defaultClientId?: string }
  | { mode: 'edit'; project: Project; defaultClientId?: undefined }
);

export function ProjectFormDialog(props: ProjectFormDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {props.open ? <ProjectForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ProjectForm(props: ProjectFormDialogProps) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const create = useCreateProject();
  const update = useUpdateProject();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const editing = props.mode === 'edit';
  const source = editing ? props.project : undefined;

  const schema = z.object({
    client_id: z.string({ error: t('forms.required') }).min(1, t('forms.required')),
    title: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(150, t('forms.tooLong', { max: 150 })),
    description: z.string().max(10_000, t('forms.tooLong', { max: 10_000 })),
    budget_ht: z
      .string()
      .refine((value) => value.trim() === '' || isValidAmount(value), t('projects.invalidBudget')),
    deadline: z.string(),
    status: z.enum(START_STATUSES),
  });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      client_id: source?.client_id ?? props.defaultClientId ?? '',
      title: source?.title ?? '',
      description: fromNullable(source?.description),
      budget_ht:
        source?.budget_ht === null || source?.budget_ht === undefined
          ? ''
          : String(source.budget_ht),
      deadline: source?.deadline?.slice(0, 10) ?? '',
      status: 'pending',
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setConflict(false);
    const cents = values.budget_ht.trim() === '' ? null : toCents(values.budget_ht);
    const common = {
      client_id: values.client_id,
      title: values.title.trim(),
      description: toNullable(values.description),
      deadline: values.deadline === '' ? null : values.deadline,
      ...(cents === null ? {} : { budget_ht: fromCents(cents) }),
    };
    try {
      if (props.mode === 'edit') {
        await update.mutateAsync({
          id: props.project.id ?? '',
          body: { ...common, version: props.project.version ?? 1 },
        });
        toast.success(t('projects.form.updated', { title: common.title }));
        props.onOpenChange(false);
      } else {
        const created = await create.mutateAsync({ ...common, status: values.status });
        toast.success(t('projects.form.created', { title: common.title }));
        props.onOpenChange(false);
        if (created.id) {
          void navigate({ to: '/projects/$projectId', params: { projectId: created.id } });
        }
      }
    } catch (error) {
      if (isApiError(error) && error.is('VERSION_CONFLICT')) {
        setConflict(true);
        return;
      }
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  const reload = () => {
    if (props.mode !== 'edit' || !props.project.id) return;
    void queryClient.invalidateQueries({ queryKey: projectKeys.detail(props.project.id) });
    props.onOpenChange(false);
  };

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {editing
            ? t('projects.form.editTitle', { title: props.project.title ?? '' })
            : t('projects.form.createTitle')}
        </DialogTitle>
        <DialogDescription>{t('projects.form.description')}</DialogDescription>
      </DialogHeader>

      {conflict ? (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{t('projects.form.conflict')}</p>
          <Button type="button" size="sm" variant="outline" onClick={reload}>
            {t('projects.form.reload')}
          </Button>
        </div>
      ) : null}

      <Field label={t('projects.fields.title')} error={errors.title?.message} required>
        {(control) => <Input {...control} autoComplete="off" {...form.register('title')} />}
      </Field>
      <Controller
        control={form.control}
        name="client_id"
        render={({ field }) => (
          <Field label={t('projects.fields.client')} error={errors.client_id?.message} required>
            {(control) => (
              <ClientPicker
                {...control}
                value={field.value || null}
                onChange={(id) => field.onChange(id ?? '')}
              />
            )}
          </Field>
        )}
      />
      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="budget_ht"
          render={({ field }) => (
            <Field label={t('projects.fields.budget')} error={errors.budget_ht?.message}>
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
          name="deadline"
          render={({ field }) => (
            <Field label={t('projects.fields.deadline')} error={errors.deadline?.message}>
              {(control) => (
                <DateField {...control} value={field.value} onChange={field.onChange} />
              )}
            </Field>
          )}
        />
      </div>
      {editing ? null : (
        <Controller
          control={form.control}
          name="status"
          render={({ field }) => (
            <Field label={t('projects.fields.status')} error={errors.status?.message}>
              {(control) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => isStartStatus(value) && field.onChange(value)}
                >
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {START_STATUSES.map((status) => (
                      <SelectItem key={status} value={status}>
                        {t(`projects.status.${status}` as const)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
        />
      )}
      <Field label={t('projects.fields.description')} error={errors.description?.message}>
        {(control) => <Textarea {...control} rows={4} {...form.register('description')} />}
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
              : t('projects.form.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
