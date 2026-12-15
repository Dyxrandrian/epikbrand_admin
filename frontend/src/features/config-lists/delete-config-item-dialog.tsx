import { useState } from 'react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import { Label } from '@/components/ui/label';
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
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {
  CONFIG_LIST_DEFINITIONS,
  useConfigList,
  useDeleteConfigItem,
  type ConfigItem,
  type ConfigListKey,
} from './config-lists-api';

interface DeleteConfigItemDialogProps {
  list: ConfigListKey;
  item: ConfigItem | null;
  onOpenChange: (open: boolean) => void;
}

/**
 * Suppression d'un élément de configuration. S'il est utilisé, le serveur répond 409
 * (REFERENCE_CONFLICT) : on propose alors de déplacer les objets rattachés vers un autre élément.
 */
export function DeleteConfigItemDialog({ list, item, onOpenChange }: DeleteConfigItemDialogProps) {
  return (
    <AlertDialog open={item !== null} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        {item ? (
          <DeleteBody key={item.id} list={list} item={item} onOpenChange={onOpenChange} />
        ) : null}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function DeleteBody({
  list,
  item,
  onOpenChange,
}: {
  list: ConfigListKey;
  item: ConfigItem;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const remove = useDeleteConfigItem(list);
  const canReassign = CONFIG_LIST_DEFINITIONS[list].reassign;
  const [inUse, setInUse] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [target, setTarget] = useState<string>('');
  // Les autres éléments de la liste, chargés seulement si un déplacement est nécessaire.
  const others = useConfigList(
    list,
    { per_page: 100, sort: 'name' },
    inUse !== null && canReassign,
  );
  const choices = (others.data?.items ?? []).filter((other) => other.id && other.id !== item.id);

  const name = item.name ?? '';
  const confirm = async () => {
    if (!item.id) return;
    setError(null);
    try {
      await remove.mutateAsync({ id: item.id, reassignTo: inUse ? target : undefined });
      toast.success(
        inUse
          ? t('configLists.deletedReassigned', {
              name,
              target: choices.find((choice) => choice.id === target)?.name ?? '',
            })
          : t('configLists.deleted', { name }),
      );
      onOpenChange(false);
    } catch (caught) {
      if (isApiError(caught) && caught.is('REFERENCE_CONFLICT') && inUse === null) {
        setInUse(caught.message);
        return;
      }
      setError(errorMessage(caught, t));
    }
  };

  const pending = remove.isPending;
  const blocked = inUse !== null && (!canReassign || target === '');

  return (
    <>
      <AlertDialogHeader>
        <AlertDialogTitle>{t('configLists.deleteTitle', { name })}</AlertDialogTitle>
        <AlertDialogDescription>
          {inUse
            ? canReassign
              ? t('configLists.inUseReassign')
              : t('configLists.inUseBlocked')
            : t('configLists.deleteDescription')}
        </AlertDialogDescription>
      </AlertDialogHeader>

      {inUse ? (
        <p className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">{inUse}</p>
      ) : null}

      {inUse && canReassign ? (
        <div className="space-y-1.5">
          <Label htmlFor="reassign-target">{t('configLists.reassignTo')}</Label>
          <Select value={target} onValueChange={setTarget} disabled={others.isPending}>
            <SelectTrigger id="reassign-target" className="w-full">
              <SelectValue
                placeholder={others.isPending ? t('states.loading') : t('configLists.chooseTarget')}
              />
            </SelectTrigger>
            <SelectContent>
              {choices.map((choice) => (
                <SelectItem key={choice.id} value={choice.id ?? ''}>
                  {choice.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {others.isSuccess && choices.length === 0 ? (
            <p className="text-xs text-muted-foreground">{t('configLists.noTarget')}</p>
          ) : null}
        </div>
      ) : null}

      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {error}
        </p>
      ) : null}

      <AlertDialogFooter>
        <AlertDialogCancel disabled={pending}>{t('actions.cancel')}</AlertDialogCancel>
        {inUse && !canReassign ? null : (
          <Button
            variant="destructive"
            disabled={pending || blocked}
            onClick={() => void confirm()}
          >
            {pending
              ? t('actions.working')
              : inUse
                ? t('configLists.reassignAndDelete')
                : t('configLists.delete')}
          </Button>
        )}
      </AlertDialogFooter>
    </>
  );
}
