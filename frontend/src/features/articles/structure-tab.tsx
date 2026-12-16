import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Building2, Pencil, Plus, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { z } from 'zod';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { ResetFilters, SearchFilter } from '@/components/data/filter-bar';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { EmptyState } from '@/components/states/empty-state';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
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
import { useCan } from '@/features/auth';
import {
  useAgencyStructure,
  useDeleteStructureElement,
  useSaveStructureElement,
  useStructureTypes,
  type StructureGroup,
} from './articles-api';

type StructureElement = StructureGroup['elements'][number];

interface Editing {
  element?: StructureElement;
  typeId?: string;
}

/** Structure de l'agence : départements, outils, procédures… regroupés par type. */
export function StructureTab() {
  const { t } = useTranslation();
  const [q, setQ] = useState<string | undefined>();
  const structure = useAgencyStructure(q);
  const canWrite = useCan('POST /agency-structure');
  const [editing, setEditing] = useState<Editing | null>(null);
  const [deleting, setDeleting] = useState<StructureElement | null>(null);
  const remove = useDeleteStructureElement();

  const groups = (structure.data ?? []).filter((group) => !q || group.elements.length > 0);

  return (
    <section aria-label={t('articles.structure.label')} className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <SearchFilter value={q} onChange={setQ} placeholder={t('articles.structure.search')} />
          <ResetFilters active={Boolean(q)} onReset={() => setQ(undefined)} />
        </div>
        {canWrite ? (
          <Button onClick={() => setEditing({})}>
            <Plus />
            {t('articles.structure.add')}
          </Button>
        ) : null}
      </div>
      {structure.isPending ? (
        <LoadingState />
      ) : structure.isError ? (
        <ErrorState error={structure.error} onRetry={() => void structure.refetch()} />
      ) : groups.length === 0 ? (
        <EmptyState
          icon={Building2}
          title={q ? t('articles.structure.emptySearch', { q }) : t('articles.structure.empty')}
          description={t('articles.structure.emptyHint')}
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {groups.map((group) => (
            <section
              key={group.type.id}
              aria-labelledby={`structure-${group.type.id}`}
              className="space-y-3 rounded-lg border border-border bg-card p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id={`structure-${group.type.id}`} className="font-semibold">
                  {group.type.name}
                  <span className="ml-2 text-xs font-normal text-muted-foreground">
                    {group.elements.length}
                  </span>
                </h2>
                {canWrite ? (
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setEditing({ typeId: group.type.id })}
                    aria-label={t('articles.structure.addTo', { type: group.type.name })}
                  >
                    <Plus />
                  </Button>
                ) : null}
              </div>
              {group.elements.length === 0 ? (
                <p className="text-sm text-muted-foreground">{t('articles.structure.noElement')}</p>
              ) : (
                <ul className="divide-y divide-border">
                  {group.elements.map((element) => (
                    <li key={element.id} className="flex items-start justify-between gap-2 py-2">
                      <div className="min-w-0 space-y-0.5">
                        <p className="text-sm font-medium">{element.value}</p>
                        {element.description ? (
                          <p className="text-xs whitespace-pre-line text-muted-foreground">
                            {element.description}
                          </p>
                        ) : null}
                      </div>
                      {canWrite ? (
                        <div className="flex shrink-0 gap-1">
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={t('articles.structure.edit', { name: element.value })}
                            onClick={() => setEditing({ element, typeId: group.type.id })}
                          >
                            <Pencil />
                          </Button>
                          <Button
                            variant="ghost"
                            size="icon"
                            className="size-8"
                            aria-label={t('articles.structure.delete', { name: element.value })}
                            onClick={() => setDeleting(element)}
                          >
                            <Trash2 />
                          </Button>
                        </div>
                      ) : null}
                    </li>
                  ))}
                </ul>
              )}
            </section>
          ))}
        </div>
      )}
      {editing ? <ElementDialog editing={editing} onClose={() => setEditing(null)} /> : null}
      <ConfirmDialog
        open={deleting !== null}
        onOpenChange={(open) => {
          if (!open) setDeleting(null);
        }}
        title={t('articles.structure.deleteTitle', { name: deleting?.value ?? '' })}
        confirmLabel={t('articles.actions.delete')}
        tone="destructive"
        onConfirm={async () => {
          if (!deleting) return;
          await remove.mutateAsync(deleting.id);
          toast.success(t('articles.structure.deleted', { name: deleting.value }));
        }}
      />
    </section>
  );
}

function ElementDialog({ editing, onClose }: { editing: Editing; onClose: () => void }) {
  const { t } = useTranslation();
  const types = useStructureTypes();
  const save = useSaveStructureElement();
  const schema = z.object({
    type_id: z.string().min(1, t('forms.required')),
    value: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(255, t('forms.tooLong', { max: 255 })),
    description: z.string().max(5000, t('forms.tooLong', { max: 5000 })),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      type_id: editing.typeId ?? '',
      value: editing.element?.value ?? '',
      description: editing.element?.description ?? '',
    },
  });
  const [formError, setFormError] = useState<string | null>(null);
  const errors = form.formState.errors;

  const submit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      await save.mutateAsync({
        id: editing.element?.id,
        body: {
          type_id: values.type_id,
          value: values.value.trim(),
          description: values.description.trim() || null,
        },
      });
      toast.success(t('articles.structure.saved', { name: values.value.trim() }));
      onClose();
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <Dialog open onOpenChange={(open) => (open ? undefined : onClose())}>
      <DialogContent>
        <form onSubmit={submit} noValidate className="space-y-4">
          <DialogHeader>
            <DialogTitle>
              {editing.element
                ? t('articles.structure.editTitle', { name: editing.element.value })
                : t('articles.structure.addTitle')}
            </DialogTitle>
            <DialogDescription>{t('articles.structure.dialogHint')}</DialogDescription>
          </DialogHeader>
          <FormError message={formError} />
          <Controller
            control={form.control}
            name="type_id"
            render={({ field }) => (
              <Field label={t('articles.structure.type')} error={errors.type_id?.message} required>
                {(control) => (
                  <Select value={field.value} onValueChange={field.onChange}>
                    <SelectTrigger {...control} className="w-full">
                      <SelectValue placeholder={t('articles.structure.typePlaceholder')} />
                    </SelectTrigger>
                    <SelectContent>
                      {(types.data ?? []).map((type) => (
                        <SelectItem key={type.id} value={type.id ?? ''}>
                          {type.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                )}
              </Field>
            )}
          />
          <Field label={t('articles.structure.value')} error={errors.value?.message} required>
            {(control) => <Input {...control} autoComplete="off" {...form.register('value')} />}
          </Field>
          <Field label={t('articles.structure.description')} error={errors.description?.message}>
            {(control) => <Textarea {...control} rows={4} {...form.register('description')} />}
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" disabled={form.formState.isSubmitting}>
              {t('actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
