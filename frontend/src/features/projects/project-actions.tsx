import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useNavigate } from '@tanstack/react-router';
import { Archive, ArchiveRestore, Copy, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { z } from 'zod';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Field, FormError } from '@/components/forms/field';
import { applyApiErrorToForm } from '@/components/forms/form-errors';
import { ClientPicker } from '@/components/pickers/pickers';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { useCan } from '@/features/auth';
import { ProjectFormDialog } from './project-form-dialog';
import {
  confirmationMessage,
  useArchiveProject,
  useDeleteProject,
  useDuplicateProject,
  type Project,
} from './projects-api';

interface ProjectActionsProps {
  project: Project;
  /** Bouton « Modifier » à côté du menu (fiche) plutôt que dans le menu (liste). */
  inlineEdit?: boolean;
  onDeleted?: () => void;
}

/** Modifier, dupliquer, archiver ou restaurer, supprimer : selon les droits du rôle (R17). */
export function ProjectActions({ project, inlineEdit = false, onDeleted }: ProjectActionsProps) {
  const { t } = useTranslation();
  const canEdit = useCan('PATCH /projects/{id}');
  const canDuplicate = useCan('POST /projects/{id}/duplicate');
  const canArchive = useCan('POST /projects/{id}/archive');
  const canDelete = useCan('DELETE /projects/{id}');
  const archive = useArchiveProject();
  const [editOpen, setEditOpen] = useState(false);
  const [duplicateOpen, setDuplicateOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const id = project.id ?? '';
  const title = project.title ?? '';
  const archived = Boolean(project.archived_at);
  // Un projet archivé n'est plus modifiable : il faut d'abord le restaurer (le serveur répond 404).
  const showEdit = canEdit && !archived;
  const menuEdit = showEdit && !inlineEdit;
  if (!id || !(showEdit || canDuplicate || canArchive || canDelete)) return null;

  return (
    <>
      <div className="flex items-center justify-end gap-2">
        {showEdit && inlineEdit ? (
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil />
            {t('projects.edit')}
          </Button>
        ) : null}
        {menuEdit || canDuplicate || canArchive || canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={inlineEdit ? 'outline' : 'ghost'}
                size="icon"
                aria-label={t('projects.actionsFor', { title })}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menuEdit ? (
                <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                  <Pencil />
                  {t('projects.edit')}
                </DropdownMenuItem>
              ) : null}
              {canDuplicate ? (
                <DropdownMenuItem onSelect={() => setDuplicateOpen(true)}>
                  <Copy />
                  {t('projects.duplicate')}
                </DropdownMenuItem>
              ) : null}
              {canArchive ? (
                <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                  {archived ? <ArchiveRestore /> : <Archive />}
                  {archived ? t('projects.restore') : t('projects.archive')}
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2 />
                    {t('projects.delete')}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <ProjectFormDialog mode="edit" project={project} open={editOpen} onOpenChange={setEditOpen} />
      <DuplicateDialog project={project} open={duplicateOpen} onOpenChange={setDuplicateOpen} />
      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={
          archived ? t('projects.restoreTitle', { title }) : t('projects.archiveTitle', { title })
        }
        description={archived ? t('projects.restoreDescription') : t('projects.archiveDescription')}
        confirmLabel={archived ? t('projects.restore') : t('projects.archive')}
        onConfirm={async () => {
          await archive.mutateAsync({ id, archive: !archived });
          toast.success(
            archived ? t('projects.restored', { title }) : t('projects.archived', { title }),
          );
        }}
      />
      <DeleteDialog
        project={project}
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        onDeleted={onDeleted}
      />
    </>
  );
}

/* ---------- Duplication ---------- */

function DuplicateDialog({
  project,
  open,
  onOpenChange,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? <DuplicateForm project={project} onOpenChange={onOpenChange} /> : null}
      </DialogContent>
    </Dialog>
  );
}

function DuplicateForm({
  project,
  onOpenChange,
}: {
  project: Project;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const duplicate = useDuplicateProject();
  const [formError, setFormError] = useState<string | null>(null);

  const schema = z.object({
    title: z
      .string()
      .trim()
      .min(1, t('forms.required'))
      .max(150, t('forms.tooLong', { max: 150 })),
    client_id: z.string().min(1, t('forms.required')),
  });
  type Values = z.infer<typeof schema>;
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: t('projects.duplicateDefaultTitle', { title: project.title ?? '' }).slice(0, 150),
      client_id: project.client_id ?? '',
    },
  });
  const { errors, isSubmitting } = form.formState;

  const onSubmit = form.handleSubmit(async (values) => {
    setFormError(null);
    try {
      const copy = await duplicate.mutateAsync({
        id: project.id ?? '',
        body: { title: values.title, client_id: values.client_id },
      });
      toast.success(t('projects.duplicated', { title: copy.title ?? values.title }));
      onOpenChange(false);
      if (copy.id) void navigate({ to: '/projects/$projectId', params: { projectId: copy.id } });
    } catch (error) {
      setFormError(applyApiErrorToForm(form, error, t));
    }
  });

  return (
    <form onSubmit={onSubmit} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{t('projects.duplicateTitle', { title: project.title ?? '' })}</DialogTitle>
        <DialogDescription>{t('projects.duplicateDescription')}</DialogDescription>
      </DialogHeader>
      <Field label={t('projects.fields.title')} error={errors.title?.message} required>
        {(control) => <Input {...control} autoComplete="off" {...form.register('title')} />}
      </Field>
      <Controller
        control={form.control}
        name="client_id"
        render={({ field }) => (
          <Field
            label={t('projects.fields.client')}
            error={errors.client_id?.message}
            description={t('projects.duplicateClientHint')}
            required
          >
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
        <Button type="submit" disabled={isSubmitting}>
          {isSubmitting ? t('actions.working') : t('projects.duplicate')}
        </Button>
      </DialogFooter>
    </form>
  );
}

/* ---------- Suppression (confirmation en deux temps) ---------- */

function DeleteDialog({
  project,
  open,
  onOpenChange,
  onDeleted,
}: {
  project: Project;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDeleted?: () => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteProject();
  const [impact, setImpact] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const title = project.title ?? '';

  const close = (next: boolean) => {
    if (remove.isPending) return;
    if (!next) {
      setImpact(null);
      setError(null);
    }
    onOpenChange(next);
  };

  const confirm = async () => {
    setError(null);
    try {
      await remove.mutateAsync({ id: project.id ?? '', confirm: impact !== null });
      toast.success(t('projects.deleted', { title }));
      close(false);
      onDeleted?.();
    } catch (caught) {
      // Le serveur décrit ce qui sera effacé ou détaché : on le montre avant l'accord définitif.
      const message = confirmationMessage(caught);
      if (message && impact === null) setImpact(message);
      else setError(errorMessage(caught, t));
    }
  };

  return (
    <AlertDialog open={open} onOpenChange={close}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{t('projects.deleteTitle', { title })}</AlertDialogTitle>
          <AlertDialogDescription>
            {impact ? t('projects.deleteImpact') : t('projects.deleteDescription')}
          </AlertDialogDescription>
        </AlertDialogHeader>
        {impact ? (
          <p className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">{impact}</p>
        ) : null}
        {error ? (
          <p
            role="alert"
            className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive"
          >
            {error}
          </p>
        ) : null}
        <AlertDialogFooter>
          <AlertDialogCancel disabled={remove.isPending}>{t('actions.cancel')}</AlertDialogCancel>
          <Button variant="destructive" disabled={remove.isPending} onClick={() => void confirm()}>
            {remove.isPending
              ? t('actions.working')
              : impact
                ? t('projects.deleteForever')
                : t('projects.delete')}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
