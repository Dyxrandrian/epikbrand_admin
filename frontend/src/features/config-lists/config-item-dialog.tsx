import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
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
import { Textarea } from '@/components/ui/textarea';
import {
  CONFIG_LIST_DEFINITIONS,
  useSaveConfigItem,
  type ConfigItem,
  type ConfigItemInput,
  type ConfigListKey,
} from './config-lists-api';

const COLOR_PATTERN = /^#[0-9A-F]{6}$/;
const DEFAULT_COLOR = '#6366F1';

interface ConfigItemDialogProps {
  list: ConfigListKey;
  /** Élément modifié ; absent pour une création. */
  item: ConfigItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function ConfigItemDialog(props: ConfigItemDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {props.open ? <ConfigItemForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function ConfigItemForm({ list, item, onOpenChange }: ConfigItemDialogProps) {
  const { t } = useTranslation();
  const save = useSaveConfigItem(list);
  const [formError, setFormError] = useState<string | null>(null);
  const { extra } = CONFIG_LIST_DEFINITIONS[list];
  // Les étiquettes et types de congé ont un nom plus court (50) que les autres listes (100).
  const maxName = list === 'labels' || list === 'leave-types' ? 50 : 100;

  const schema = z
    .object({
      name: z
        .string()
        .trim()
        .min(1, t('forms.required'))
        .max(maxName, t('forms.tooLong', { max: maxName })),
      color: z.string().trim().toUpperCase(),
      description: z.string().max(1000, t('forms.tooLong', { max: 1000 })),
      default_annual_days: z
        .string()
        .trim()
        .refine((value) => {
          if (value === '') return true;
          const number = Number(value.replace(',', '.'));
          return Number.isFinite(number) && number >= 0 && number <= 366;
        }, t('configLists.invalidDays')),
    })
    .superRefine((values, ctx) => {
      if (extra === 'color' && !COLOR_PATTERN.test(values.color)) {
        ctx.addIssue({ code: 'custom', path: ['color'], message: t('configLists.invalidColor') });
      }
    });
  type Values = z.infer<typeof schema>;

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: item?.name ?? '',
      color: item?.color?.toUpperCase() ?? DEFAULT_COLOR,
      description: fromNullable(item?.description),
      default_annual_days:
        item?.default_annual_days === null || item?.default_annual_days === undefined
          ? ''
          : String(Number(item.default_annual_days)),
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;
  const color = useWatch({ control: form.control, name: 'color' });

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const input: ConfigItemInput = { name: values.name };
    if (extra === 'color') input.color = values.color;
    if (extra === 'description') input.description = toNullable(values.description);
    if (extra === 'days') {
      input.default_annual_days =
        values.default_annual_days === ''
          ? null
          : Number(values.default_annual_days.replace(',', '.'));
    }
    try {
      await save.mutateAsync({ id: item?.id, input });
      toast.success(
        item
          ? t('configLists.updated', { name: values.name })
          : t('configLists.created', { name: values.name }),
      );
      onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  const listLabel = t(`configLists.lists.${list}.one` as const);

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {item
            ? t('configLists.editTitle', { name: item.name ?? '' })
            : t('configLists.createTitle', { item: listLabel })}
        </DialogTitle>
        <DialogDescription>{t(`configLists.lists.${list}.hint` as const)}</DialogDescription>
      </DialogHeader>

      <Field label={t('configLists.fields.name')} error={errors.name?.message} required>
        {(control) => <Input {...control} autoComplete="off" {...form.register('name')} />}
      </Field>

      {extra === 'color' ? (
        <Field label={t('configLists.fields.color')} error={errors.color?.message} required>
          {(control) => (
            <div className="flex items-center gap-2">
              <input
                type="color"
                aria-label={t('configLists.pickColor')}
                value={COLOR_PATTERN.test(color) ? color : DEFAULT_COLOR}
                onChange={(event) =>
                  form.setValue('color', event.target.value.toUpperCase(), { shouldDirty: true })
                }
                className="h-9 w-12 cursor-pointer rounded-md border border-input bg-background p-1"
              />
              <Input {...control} maxLength={7} className="uppercase" {...form.register('color')} />
            </div>
          )}
        </Field>
      ) : null}

      {extra === 'description' ? (
        <Field label={t('configLists.fields.description')} error={errors.description?.message}>
          {(control) => <Textarea {...control} rows={3} {...form.register('description')} />}
        </Field>
      ) : null}

      {extra === 'days' ? (
        <Field
          label={t('configLists.fields.days')}
          error={errors.default_annual_days?.message}
          description={t('configLists.daysHint')}
        >
          {(control) => (
            <Input {...control} inputMode="decimal" {...form.register('default_annual_days')} />
          )}
        </Field>
      ) : null}

      <FormError message={formError} />
      <DialogFooter>
        <Button
          type="button"
          variant="outline"
          disabled={isSubmitting}
          onClick={() => onOpenChange(false)}
        >
          {t('actions.cancel')}
        </Button>
        <Button type="submit" disabled={isSubmitting || (item !== null && !isDirty)}>
          {isSubmitting ? t('actions.working') : item ? t('actions.save') : t('configLists.create')}
        </Button>
      </DialogFooter>
    </form>
  );
}
