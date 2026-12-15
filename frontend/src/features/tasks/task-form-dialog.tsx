import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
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
import { ProjectPicker } from '@/components/pickers/pickers';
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
import { toCompanyIsoDate } from '@/lib/format';
import { companyDayToIso } from '@/lib/zoned-date';
import { LabelChip } from './task-badges';
import { LabelsPicker, PeopleList, PeoplePicker } from './task-pickers';
import {
  TASK_PRIORITIES,
  TASK_STATUSES,
  taskKeys,
  useCreateTask,
  useLabels,
  useUpdateTask,
  type Task,
  type TaskPerson,
} from './tasks-api';

type TaskFormDialogProps = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Tâche créée : pour l'ouvrir dans le panneau. */
  onCreated?: (task: Task) => void;
} & (
  | {
      mode: 'create';
      task?: undefined;
      /** Projet imposé (fiche projet, Kanban) ; sinon il est choisi dans le formulaire. */
      projectId?: string;
      /** Crée une sous-tâche de cette tâche. */
      parent?: Task;
      defaultStatus?: (typeof TASK_STATUSES)[number];
      limited?: undefined;
    }
  | {
      mode: 'edit';
      task: Task;
      projectId?: undefined;
      parent?: undefined;
      defaultStatus?: undefined;
      /** Collaborateur : seule la description de ses tâches est modifiable (TaskService). */
      limited?: boolean;
    }
);

export function TaskFormDialog(props: TaskFormDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {props.open ? <TaskForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

const dayOf = (value: string | null | undefined) =>
  value ? toCompanyIsoDate(new Date(value)) : '';

function TaskForm(props: TaskFormDialogProps) {
  const { t } = useTranslation();
  const queryClient = useQueryClient();
  const create = useCreateTask();
  const update = useUpdateTask();
  const labels = useLabels();
  const [formError, setFormError] = useState<string | null>(null);
  const [conflict, setConflict] = useState(false);
  const [people, setPeople] = useState<TaskPerson[]>([]);
  const editing = props.mode === 'edit';
  const limited = props.mode === 'edit' && props.limited === true;
  const source = editing ? props.task : undefined;
  const fixedProject = props.parent?.project_id ?? props.projectId;

  const schema = z
    .object({
      project_id: z.string().min(1, t('forms.required')),
      title: z
        .string()
        .trim()
        .min(1, t('forms.required'))
        .max(150, t('forms.tooLong', { max: 150 })),
      description: z.string().max(10_000, t('forms.tooLong', { max: 10_000 })),
      status: z.enum(TASK_STATUSES),
      priority: z.enum(TASK_PRIORITIES),
      start: z.string(),
      end: z.string(),
      label_ids: z.array(z.string()),
    })
    .refine((values) => !values.start || !values.end || values.end >= values.start, {
      path: ['end'],
      message: t('tasks.form.endBeforeStart'),
    });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      project_id: source?.project_id ?? fixedProject ?? '',
      title: source?.title ?? '',
      description: fromNullable(source?.description),
      status: props.mode === 'create' ? (props.defaultStatus ?? 'todo') : 'todo',
      priority:
        source?.priority && (TASK_PRIORITIES as readonly string[]).includes(source.priority)
          ? source.priority
          : 'medium',
      start: dayOf(source?.start_date),
      end: dayOf(source?.end_date),
      label_ids: [],
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    setConflict(false);
    const dates = {
      start_date: values.start ? companyDayToIso(values.start, 'start') : null,
      end_date: values.end ? companyDayToIso(values.end, 'end') : null,
    };
    try {
      if (props.mode === 'edit') {
        const body = limited
          ? { version: props.task.version, description: toNullable(values.description) }
          : {
              version: props.task.version,
              title: values.title.trim(),
              description: toNullable(values.description),
              priority: values.priority,
              // Seules les dates changées sont envoyées : l'heure d'origine reste intacte sinon.
              ...(values.start !== dayOf(props.task.start_date)
                ? { start_date: dates.start_date }
                : {}),
              ...(values.end !== dayOf(props.task.end_date) ? { end_date: dates.end_date } : {}),
            };
        await update.mutateAsync({ id: props.task.id, body });
        toast.success(t('tasks.form.updated', { title: props.task.title }));
        props.onOpenChange(false);
      } else {
        const created = await create.mutateAsync({
          project_id: values.project_id,
          parent_task_id: props.parent?.id,
          title: values.title.trim(),
          description: toNullable(values.description),
          status: values.status,
          priority: values.priority,
          ...dates,
          assignee_ids: people.map((person) => person.id),
          label_ids: values.label_ids,
        });
        toast.success(t('tasks.form.created', { title: created.title }));
        props.onOpenChange(false);
        props.onCreated?.(created);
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
    if (props.mode !== 'edit') return;
    void queryClient.invalidateQueries({ queryKey: taskKeys.detail(props.task.id) });
    props.onOpenChange(false);
  };

  const labelById = new Map((labels.data ?? []).map((label) => [label.id ?? '', label]));

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {props.mode === 'edit'
            ? t('tasks.form.editTitle', { title: props.task.title })
            : props.parent
              ? t('tasks.form.subtaskTitle', { title: props.parent.title })
              : t('tasks.form.createTitle')}
        </DialogTitle>
        <DialogDescription>
          {limited ? t('tasks.form.limitedDescription') : t('tasks.form.description')}
        </DialogDescription>
      </DialogHeader>

      {conflict ? (
        <div
          role="alert"
          className="space-y-2 rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
        >
          <p>{t('tasks.form.conflict')}</p>
          <Button type="button" size="sm" variant="outline" onClick={reload}>
            {t('tasks.form.reload')}
          </Button>
        </div>
      ) : null}

      {limited ? null : (
        <Field label={t('tasks.fields.title')} error={errors.title?.message} required>
          {(control) => <Input {...control} autoComplete="off" {...form.register('title')} />}
        </Field>
      )}

      {editing || fixedProject ? null : (
        <Controller
          control={form.control}
          name="project_id"
          render={({ field }) => (
            <Field label={t('tasks.fields.project')} error={errors.project_id?.message} required>
              {(control) => (
                <ProjectPicker
                  {...control}
                  value={field.value || null}
                  onChange={(id) => field.onChange(id ?? '')}
                />
              )}
            </Field>
          )}
        />
      )}

      {limited ? null : (
        <div className="grid gap-4 sm:grid-cols-2">
          {editing ? null : (
            <Controller
              control={form.control}
              name="status"
              render={({ field }) => (
                <Field label={t('tasks.fields.status')}>
                  {(control) => (
                    <Select value={field.value} onValueChange={field.onChange}>
                      <SelectTrigger {...control} className="w-full">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {TASK_STATUSES.map((status) => (
                          <SelectItem key={status} value={status}>
                            {t(`tasks.status.${status}` as const)}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  )}
                </Field>
              )}
            />
          )}
          <Controller
            control={form.control}
            name="priority"
            render={({ field }) => (
              <Field label={t('tasks.fields.priority')}>
                {(control) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {TASK_PRIORITIES.map((priority) => (
                        <SelectItem key={priority} value={priority}>
                          {t(`tasks.priority.${priority}` as const)}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="start"
            render={({ field }) => (
              <Field label={t('tasks.fields.startDate')} error={errors.start?.message}>
                {(control) => (
                  <DateField
                    {...control}
                    className="w-full"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              </Field>
            )}
          />
          <Controller
            control={form.control}
            name="end"
            render={({ field }) => (
              <Field label={t('tasks.fields.endDate')} error={errors.end?.message}>
                {(control) => (
                  <DateField
                    {...control}
                    className="w-full"
                    value={field.value}
                    onChange={field.onChange}
                  />
                )}
              </Field>
            )}
          />
        </div>
      )}

      <Field label={t('tasks.fields.description')} error={errors.description?.message}>
        {(control) => <Textarea {...control} rows={4} {...form.register('description')} />}
      </Field>

      {editing ? null : (
        <>
          <div className="space-y-2">
            <p className="text-sm font-medium">{t('tasks.fields.assignees')}</p>
            <PeopleList
              people={people}
              onRemove={(person) => setPeople(people.filter((item) => item.id !== person.id))}
              removeLabel={(person) => t('tasks.removeAssignee', { name: person.name })}
            />
            <PeoplePicker value={people} onChange={setPeople} />
          </div>
          <Controller
            control={form.control}
            name="label_ids"
            render={({ field }) => (
              <div className="space-y-2">
                <p className="text-sm font-medium">{t('tasks.fields.labels')}</p>
                {field.value.length > 0 ? (
                  <div className="flex flex-wrap gap-1.5">
                    {field.value.map((id) => {
                      const label = labelById.get(id);
                      return label ? (
                        <LabelChip
                          key={id}
                          label={{ id, name: label.name ?? '', color: label.color ?? '' }}
                        />
                      ) : null;
                    })}
                  </div>
                ) : null}
                <LabelsPicker value={field.value} onChange={field.onChange} />
              </div>
            )}
          />
        </>
      )}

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
              : t('tasks.form.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
