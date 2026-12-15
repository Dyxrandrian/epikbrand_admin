import { useState } from 'react';
import { MoreHorizontal, Pencil, Power, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useAuthStore, useCan } from '@/features/auth';
import { UserFormDialog } from './user-form-dialog';
import { useDeleteUser, useResendInvitation, useSetUserActive, type UserDetail } from './users-api';

/** Actions d'une ligne de la liste (admin) : modifier, renvoyer l'invitation, désactiver, supprimer. */
export function UserRowActions({ user }: { user: UserDetail }) {
  const { t } = useTranslation();
  const canEdit = useCan('PATCH /users/{id}');
  const canDelete = useCan('DELETE /users/{id}');
  const canResend = useCan('POST /auth/invitations/{userId}/resend');
  const selfId = useAuthStore((s) => s.profile?.id);
  const setActive = useSetUserActive();
  const deleteUser = useDeleteUser();
  const resend = useResendInvitation();
  const [editOpen, setEditOpen] = useState(false);
  const [toggleOpen, setToggleOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const id = user.id ?? '';
  const name = user.name ?? '';
  const active = user.is_active === true;
  // Pas d'action sur son propre compte : le serveur la refuserait (SELF_ACTION_FORBIDDEN).
  const isSelf = id === selfId;
  const pending = active && user.is_verified === false;

  const showToggle = canEdit && !isSelf && user.is_active !== undefined;
  const showResend = canResend && pending;
  const showDelete = canDelete && !isSelf;
  if (!id || !(canEdit || showResend || showDelete)) return null;

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={t('users.actionsFor', { name })}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {canEdit ? (
            <DropdownMenuItem onSelect={() => setEditOpen(true)}>
              <Pencil />
              {t('users.edit')}
            </DropdownMenuItem>
          ) : null}
          {showResend ? (
            <DropdownMenuItem
              disabled={resend.isPending}
              onSelect={() =>
                resend.mutate(id, {
                  onSuccess: () => toast.success(t('users.invitationResent', { name })),
                  onError: (error) => toast.error(errorMessage(error, t)),
                })
              }
            >
              <Send />
              {t('users.resendInvitation')}
            </DropdownMenuItem>
          ) : null}
          {showToggle ? (
            <DropdownMenuItem onSelect={() => setToggleOpen(true)}>
              <Power />
              {active ? t('users.deactivate') : t('users.reactivate')}
            </DropdownMenuItem>
          ) : null}
          {showDelete ? (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                <Trash2 />
                {t('users.delete')}
              </DropdownMenuItem>
            </>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>

      <UserFormDialog mode="edit" user={user} open={editOpen} onOpenChange={setEditOpen} />
      <ConfirmDialog
        open={toggleOpen}
        onOpenChange={setToggleOpen}
        tone={active ? 'destructive' : 'default'}
        title={active ? t('users.deactivateTitle', { name }) : t('users.reactivateTitle', { name })}
        description={active ? t('users.deactivateDescription') : t('users.reactivateDescription')}
        confirmLabel={active ? t('users.deactivate') : t('users.reactivate')}
        onConfirm={async () => {
          await setActive.mutateAsync({ id, active: !active });
          toast.success(
            active ? t('users.deactivated', { name }) : t('users.reactivated', { name }),
          );
        }}
      />
      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        title={t('users.deleteTitle', { name })}
        description={t('users.deleteDescription')}
        confirmLabel={t('users.delete')}
        onConfirm={async () => {
          await deleteUser.mutateAsync(id);
          toast.success(t('users.deleted', { name }));
        }}
      />
    </>
  );
}
