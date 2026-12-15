import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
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
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import {
  INTERACTION_TYPES,
  isInteractionType,
  useCreateInteraction,
  useUpdateInteraction,
  type Interaction,
} from './clients-api';

const pad = (value: number) => String(value).padStart(2, '0');

/** Date → valeur d'un champ `datetime-local` (heure du poste). */
function toLocalInput(date: Date): string {
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** Le serveur refuse une date future ; une minute de marge pour « maintenant ». */
function isNotFuture(value: string): boolean {
  return new Date(value).getTime() <= Date.now() + 60_000;
}

interface InteractionDialogProps {
  clientId: string;
  clientName: string;
  /** Interaction modifiée ; absente pour un ajout. */
  interaction: Interaction | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function InteractionDialog(props: InteractionDialogProps) {
  return (
    <Dialog open={props.open} onOpenChange={props.onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        {props.open ? <InteractionForm {...props} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function InteractionForm({
  clientId,
  clientName,
  interaction,
  onOpenChange,
}: InteractionDialogProps) {
  const { t } = useTranslation();
  const create = useCreateInteraction(clientId);
  const update = useUpdateInteraction(clientId);
  const [formError, setFormError] = useState<string | null>(null);
  const [now] = useState(() => toLocalInput(new Date()));

  const schema = z.object({
    type: z.enum(INTERACTION_TYPES),
    summary: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(5000, t('forms.tooLong', { max: 5000 })),
    interaction_date: z
      .string()
      .min(1, t('forms.required'))
      .refine(
        (value) => !Number.isNaN(new Date(value).getTime()),
        t('clients.interactions.invalidDate'),
      )
      .refine(isNotFuture, t('clients.interactions.futureDate')),
  });
  type Values = z.infer<typeof schema>;

  const initialDate = interaction?.interaction_date ? new Date(interaction.interaction_date) : null;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type: isInteractionType(interaction?.type) ? interaction.type : 'call',
      summary: interaction?.summary ?? '',
      interaction_date:
        initialDate && !Number.isNaN(initialDate.getTime()) ? toLocalInput(initialDate) : now,
    },
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    const body = {
      type: values.type,
      summary: values.summary,
      // Heure saisie sur le poste, envoyée en horodatage complet (le serveur la range en UTC).
      interaction_date: new Date(values.interaction_date).toISOString(),
    };
    try {
      if (interaction?.id) {
        await update.mutateAsync({ id: interaction.id, body });
        toast.success(t('clients.interactions.updated'));
      } else {
        await create.mutateAsync(body);
        toast.success(t('clients.interactions.created'));
      }
      onOpenChange(false);
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>
          {interaction ? t('clients.interactions.editTitle') : t('clients.interactions.addTitle')}
        </DialogTitle>
        <DialogDescription>{clientName}</DialogDescription>
      </DialogHeader>

      <div className="grid gap-4 sm:grid-cols-2">
        <Controller
          control={form.control}
          name="type"
          render={({ field }) => (
            <Field label={t('clients.interactions.type')} error={errors.type?.message} required>
              {(control) => (
                <Select
                  value={field.value}
                  onValueChange={(value) => isInteractionType(value) && field.onChange(value)}
                >
                  <SelectTrigger {...control} className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {INTERACTION_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {t(`clients.interactions.types.${type}` as const)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </Field>
          )}
        />
        <Field
          label={t('clients.interactions.date')}
          error={errors.interaction_date?.message}
          required
        >
          {(control) => (
            <Input
              {...control}
              type="datetime-local"
              max={now}
              {...form.register('interaction_date')}
            />
          )}
        </Field>
      </div>
      <Field label={t('clients.interactions.summary')} error={errors.summary?.message} required>
        {(control) => (
          <Textarea
            {...control}
            rows={5}
            placeholder={t('clients.interactions.summaryPlaceholder')}
            {...form.register('summary')}
          />
        )}
      </Field>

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
        <Button type="submit" disabled={isSubmitting || (interaction !== null && !isDirty)}>
          {isSubmitting ? t('actions.working') : t('actions.save')}
        </Button>
      </DialogFooter>
    </form>
  );
}
