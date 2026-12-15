import { useState } from 'react';
import { Archive, ArchiveRestore, MoreHorizontal, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/features/auth';
import { ClientFormDialog } from './client-form-dialog';
import { useArchiveClient, useDeleteClient, type Client } from './clients-api';

interface ClientActionsProps {
  client: Client;
  /** Après une suppression réussie (ex. quitter la fiche). */
  onDeleted?: () => void;
  /** Bouton « Modifier » visible à côté du menu (fiche) plutôt que dans le menu (liste). */
  inlineEdit?: boolean;
}

/** Modifier, archiver ou restaurer, supprimer : selon les droits du rôle (R17). */
export function ClientActions({ client, onDeleted, inlineEdit = false }: ClientActionsProps) {
  const { t } = useTranslation();
  const canEdit = useCan('PATCH /clients/{id}');
  const canArchive = useCan('POST /clients/{id}/archive');
  const canDelete = useCan('DELETE /clients/{id}');
  const archive = useArchiveClient();
  const remove = useDeleteClient();
  const [editOpen, setEditOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const id = client.id ?? '';
  const name = client.company_name ?? '';
  const archived = Boolean(client.archived_at);
  // Un client archivé n'est plus modifiable (le serveur répond 404) : il faut d'abord le restaurer.
  const showEdit = canEdit && !archived;
  const menuEdit = showEdit && !inlineEdit;
  if (!id || !(showEdit || canArchive || canDelete)) return null;

  return (
    <>
      <div className="flex items-center justify-end gap-2">
        {showEdit && inlineEdit ? (
          <Button variant="outline" onClick={() => setEditOpen(true)}>
            <Pencil />
            {t('clients.edit')}
          </Button>
        ) : null}
        {menuEdit || canArchive || canDelete ? (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button
                variant={inlineEdit ? 'outline' : 'ghost'}
                size="icon"
                aria-label={t('clients.actionsFor', { name })}
              >
                <MoreHorizontal />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {menuEdit ? (
                <DropdownMenuItem onSelect={() => setEditOpen(true)}>
                  <Pencil />
                  {t('clients.edit')}
                </DropdownMenuItem>
              ) : null}
              {canArchive ? (
                <DropdownMenuItem onSelect={() => setArchiveOpen(true)}>
                  {archived ? <ArchiveRestore /> : <Archive />}
                  {archived ? t('clients.restore') : t('clients.archive')}
                </DropdownMenuItem>
              ) : null}
              {canDelete ? (
                <>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                    <Trash2 />
                    {t('clients.delete')}
                  </DropdownMenuItem>
                </>
              ) : null}
            </DropdownMenuContent>
          </DropdownMenu>
        ) : null}
      </div>

      <ClientFormDialog mode="edit" client={client} open={editOpen} onOpenChange={setEditOpen} />
      <ConfirmDialog
        open={archiveOpen}
        onOpenChange={setArchiveOpen}
        title={archived ? t('clients.restoreTitle', { name }) : t('clients.archiveTitle', { name })}
        description={archived ? t('clients.restoreDescription') : t('clients.archiveDescription')}
        confirmLabel={archived ? t('clients.restore') : t('clients.archive')}
        onConfirm={async () => {
          await archive.mutateAsync({ id, archive: !archived });
          toast.success(
            archived ? t('clients.restored', { name }) : t('clients.archived', { name }),
          );
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        title={t('clients.deleteTitle', { name })}
        description={t('clients.deleteDescription')}
        confirmLabel={t('clients.delete')}
        onConfirm={async () => {
          await remove.mutateAsync(id);
          toast.success(t('clients.deleted', { name }));
          onDeleted?.();
        }}
      />
    </>
  );
}
