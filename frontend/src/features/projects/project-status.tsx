import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslation } from 'react-i18next';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/features/auth';
import {
  confirmationMessage,
  isProjectStatus,
  PROJECT_STATUSES,
  useChangeProjectStatus,
  type Project,
  type ProjectStatus,
} from './projects-api';

export function ProjectStatusBadge({ status }: { status: string | undefined }) {
  const { t } = useTranslation();
  if (!isProjectStatus(status)) return null;
  return (
    <Badge
      variant={status === 'ongoing' ? 'default' : status === 'delivered' ? 'secondary' : 'outline'}
    >
      {t(`projects.status.${status}` as const)}
    </Badge>
  );
}

/**
 * Changement de statut (admin, manager). Passer à « livré » est toujours confirmé ; si des tâches
 * restent ouvertes, le serveur le signale (409 CONFIRMATION_REQUIRED) et l'on confirme une seconde fois.
 */
export function ProjectStatusControl({ project }: { project: Project }) {
  const { t } = useTranslation();
  const canChange = useCan('PATCH /projects/{id}/status');
  const change = useChangeProjectStatus();
  const [target, setTarget] = useState<ProjectStatus | null>(null);
  const [serverWarning, setServerWarning] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const status = isProjectStatus(project.status) ? project.status : undefined;
  const title = project.title ?? '';
  // Un projet archivé n'est plus modifiable : le serveur répond 404 tant qu'il n'est pas restauré.
  if (!canChange || project.archived_at || !project.id)
    return <ProjectStatusBadge status={status} />;

  const close = () => {
    if (change.isPending) return;
    setTarget(null);
    setServerWarning(null);
    setError(null);
  };

  const apply = async (next: ProjectStatus, confirm: boolean) => {
    setError(null);
    try {
      await change.mutateAsync({
        id: project.id ?? '',
        version: project.version ?? 1,
        status: next,
        confirm,
      });
      toast.success(
        t('projects.statusChanged', { title, status: t(`projects.status.${next}` as const) }),
      );
      setTarget(null);
      setServerWarning(null);
    } catch (caught) {
      const warning = confirmationMessage(caught);
      if (warning && !confirm) {
        setTarget(next);
        setServerWarning(warning);
        return;
      }
      const message =
        isApiError(caught) && caught.is('VERSION_CONFLICT')
          ? t('projects.versionConflict')
          : errorMessage(caught, t);
      if (target) setError(message);
      else toast.error(message);
    }
  };

  const pick = (value: string) => {
    if (!isProjectStatus(value) || value === status) return;
    // « Livré » est confirmé avant tout envoi ; les autres statuts s'appliquent directement.
    if (value === 'delivered') setTarget(value);
    else void apply(value, false);
  };

  const current = status
    ? t(`projects.status.${status}` as const)
    : t('projects.changeStatusShort');

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            size="sm"
            disabled={change.isPending}
            aria-label={t('projects.changeStatusOf', { status: current, title })}
          >
            {current}
            <ChevronDown />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup value={status} onValueChange={pick}>
            {PROJECT_STATUSES.map((option) => (
              <DropdownMenuRadioItem key={option} value={option}>
                {t(`projects.status.${option}` as const)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>

      <AlertDialog open={target !== null} onOpenChange={(open) => !open && close()}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('projects.deliverTitle', { title })}</AlertDialogTitle>
            <AlertDialogDescription>
              {serverWarning ? t('projects.deliverOpenTasks') : t('projects.deliverDescription')}
            </AlertDialogDescription>
          </AlertDialogHeader>
          {serverWarning ? (
            <p className="rounded-md bg-muted px-3 py-2 text-sm text-foreground">{serverWarning}</p>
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
            <AlertDialogCancel disabled={change.isPending}>{t('actions.cancel')}</AlertDialogCancel>
            <Button
              disabled={change.isPending}
              onClick={() => target && void apply(target, serverWarning !== null)}
            >
              {change.isPending
                ? t('actions.working')
                : serverWarning
                  ? t('projects.deliverAnyway')
                  : t('projects.deliver')}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
