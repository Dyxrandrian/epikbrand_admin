import { useState } from 'react';
import { MoreHorizontal, Pencil, Send, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isRole } from '@/api/permissions';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DetailList, PreviewPanel } from '@/components/data/preview-panel';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { errorMessage } from '@/api/error-message';
import { useAuthStore, useCan } from '@/features/auth';
import { formatDate, formatDateTime } from '@/lib/format';
import { UserFormDialog } from './user-form-dialog';
import {
  asDetail,
  useDeleteUser,
  useResendInvitation,
  useSetUserActive,
  useUser,
} from './users-api';
import { UserStatusBadge } from './user-status-badge';

interface UserPreviewProps {
  userId: string | undefined;
  onClose: () => void;
}

export function UserPreview({ userId, onClose }: UserPreviewProps) {
  const { t } = useTranslation();
  const user = useUser(userId);
  const canEdit = useCan('PATCH /users/{id}');
  const canDelete = useCan('DELETE /users/{id}');
  const canResend = useCan('POST /auth/invitations/{userId}/resend');
  const selfId = useAuthStore((s) => s.profile?.id);
  const setActive = useSetUserActive();
  const deleteUser = useDeleteUser();
  const resend = useResendInvitation();
  const [confirmOpen, setConfirmOpen] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [editOpen, setEditOpen] = useState(false);

  const data = user.data;
  const detail = data ? asDetail(data) : null;
  const name = data?.name ?? '';
  const active = detail?.is_active;
  // Pas d'action sur son propre compte : le serveur la refuserait (SELF_ACTION_FORBIDDEN).
  const isSelf = detail?.id === selfId;
  const canToggle = canEdit && detail !== null && active !== undefined && !isSelf;
  const pending = detail?.is_verified === false && active === true;

  // Seuls les champs présents dans la réponse sont affichés (R18).
  const items = data
    ? [
        { label: t('users.fields.email'), value: data.email },
        { label: t('users.fields.jobTitle'), value: data.job_title },
        {
          label: t('users.fields.role'),
          value: detail && isRole(detail.role) ? t(`roles.${detail.role}` as const) : undefined,
        },
        {
          label: t('users.fields.status'),
          value:
            active !== undefined ? (
              <UserStatusBadge active={active} verified={detail?.is_verified} />
            ) : undefined,
        },
        { label: t('users.fields.matricule'), value: detail?.matricule },
        { label: t('users.fields.phone'), value: detail?.phone },
        { label: t('users.fields.address'), value: detail?.address },
        {
          label: t('users.fields.lastLogin'),
          value: detail
            ? detail.last_login_at
              ? formatDateTime(detail.last_login_at)
              : t('users.never')
            : undefined,
        },
        {
          label: t('users.fields.createdAt'),
          value: detail?.created_at ? formatDate(detail.created_at) : undefined,
        },
      ].filter((item) => item.value !== undefined && item.value !== null && item.value !== '')
    : [];

  const toggle = async () => {
    if (!userId || active === undefined) return;
    await setActive.mutateAsync({ id: userId, active: !active });
    toast.success(active ? t('users.deactivated', { name }) : t('users.reactivated', { name }));
  };

  const resendInvitation = () => {
    if (!userId) return;
    resend.mutate(userId, {
      onSuccess: () => toast.success(t('users.invitationResent', { name })),
      onError: (error) => toast.error(errorMessage(error, t)),
    });
  };

  const remove = async () => {
    if (!userId) return;
    await deleteUser.mutateAsync(userId);
    toast.success(t('users.deleted', { name }));
    onClose();
  };

  const showMenu = detail !== null && ((canDelete && !isSelf) || (canResend && pending));

  return (
    <>
      <PreviewPanel
        open={Boolean(userId)}
        onOpenChange={(open) => {
          if (!open) onClose();
        }}
        title={data ? name : t('users.preview')}
        description={data?.job_title ?? undefined}
        footer={
          detail && (canEdit || canToggle || showMenu) ? (
            <div className="flex flex-wrap gap-2">
              {canEdit ? (
                <Button variant="outline" onClick={() => setEditOpen(true)}>
                  <Pencil />
                  {t('users.edit')}
                </Button>
              ) : null}
              {canToggle ? (
                <Button
                  variant={active ? 'destructive' : 'outline'}
                  onClick={() => setConfirmOpen(true)}
                >
                  {active ? t('users.deactivate') : t('users.reactivate')}
                </Button>
              ) : null}
              {showMenu ? (
                <DropdownMenu>
                  <DropdownMenuTrigger asChild>
                    <Button variant="ghost" size="icon" aria-label={t('users.moreActions')}>
                      <MoreHorizontal />
                    </Button>
                  </DropdownMenuTrigger>
                  <DropdownMenuContent align="end">
                    {canResend && pending ? (
                      <DropdownMenuItem disabled={resend.isPending} onSelect={resendInvitation}>
                        <Send />
                        {t('users.resendInvitation')}
                      </DropdownMenuItem>
                    ) : null}
                    {canDelete && !isSelf ? (
                      <DropdownMenuItem variant="destructive" onSelect={() => setDeleteOpen(true)}>
                        <Trash2 />
                        {t('users.delete')}
                      </DropdownMenuItem>
                    ) : null}
                  </DropdownMenuContent>
                </DropdownMenu>
              ) : null}
            </div>
          ) : null
        }
      >
        {user.isPending ? <LoadingState rows={6} /> : null}
        {user.isError ? (
          <ErrorState error={user.error} onRetry={() => void user.refetch()} />
        ) : null}
        {user.isSuccess ? <DetailList items={items} /> : null}
      </PreviewPanel>

      <ConfirmDialog
        open={confirmOpen}
        onOpenChange={setConfirmOpen}
        tone={active ? 'destructive' : 'default'}
        title={active ? t('users.deactivateTitle', { name }) : t('users.reactivateTitle', { name })}
        description={active ? t('users.deactivateDescription') : t('users.reactivateDescription')}
        confirmLabel={active ? t('users.deactivate') : t('users.reactivate')}
        onConfirm={toggle}
      />

      <ConfirmDialog
        open={deleteOpen}
        onOpenChange={setDeleteOpen}
        tone="destructive"
        title={t('users.deleteTitle', { name })}
        description={t('users.deleteDescription')}
        confirmLabel={t('users.delete')}
        onConfirm={remove}
      />

      {detail ? (
        <UserFormDialog mode="edit" user={detail} open={editOpen} onOpenChange={setEditOpen} />
      ) : null}
    </>
  );
}
