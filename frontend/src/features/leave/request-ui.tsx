import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/error-message';
import { mediaUrl } from '@/api/media-url';
import { Field } from '@/components/forms/field';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { formatDate, formatNumber } from '@/lib/format';
import { initials } from '@/lib/initials';
import { cn } from '@/lib/utils';
import type { RequestStatus } from './leave-api';

/* Éléments communs aux demandes de congé et de formation. */

/** Onglets de page (liens ou boutons avec aria-current). */
export const TAB_CLASS =
  'inline-flex shrink-0 items-center gap-1.5 rounded-md px-3 py-1.5 text-sm font-medium whitespace-nowrap text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring aria-[current=page]:bg-background aria-[current=page]:text-foreground aria-[current=page]:shadow-sm';

const STATUS_CLASS: Record<RequestStatus, string> = {
  pending: 'border-transparent bg-warning-bg text-warning',
  approved: 'border-transparent bg-success-bg text-success',
  rejected: 'border-transparent bg-danger-bg text-danger',
  cancelled: 'border-border text-muted-foreground line-through',
};

export function RequestStatusBadge({ status }: { status: RequestStatus }) {
  const { t } = useTranslation();
  return (
    <Badge variant="outline" className={STATUS_CLASS[status]}>
      {t(`hr.status.${status}` as const)}
    </Badge>
  );
}

export interface HrPerson {
  id: string;
  name: string;
  avatar_url: string | null;
  job_title: string | null;
}

/** Avatar, nom et poste (le poste sert à repérer les absences d'un même métier). */
export function PersonCell({ person, className }: { person: HrPerson; className?: string }) {
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      <Avatar size="sm">
        {person.avatar_url ? <AvatarImage src={mediaUrl(person.avatar_url)} alt="" /> : null}
        <AvatarFallback>{initials(person.name)}</AvatarFallback>
      </Avatar>
      <span className="flex min-w-0 flex-col">
        <span className="truncate font-medium">{person.name}</span>
        {person.job_title ? (
          <span className="truncate text-xs text-muted-foreground">{person.job_title}</span>
        ) : null}
      </span>
    </span>
  );
}

/**
 * Approuver, rejeter ou annuler avec un commentaire facultatif, transmis au demandeur.
 * Le dialogue reste ouvert pendant l'appel et affiche le refus du serveur.
 */
export function DecisionDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel,
  tone = 'default',
  onConfirm,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  confirmLabel: string;
  tone?: 'default' | 'destructive';
  onConfirm: (comment: string | undefined) => Promise<unknown>;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        {open ? (
          <DecisionForm
            title={title}
            description={description}
            confirmLabel={confirmLabel}
            tone={tone}
            onConfirm={onConfirm}
            onClose={() => onOpenChange(false)}
          />
        ) : null}
      </DialogContent>
    </Dialog>
  );
}

function DecisionForm({
  title,
  description,
  confirmLabel,
  tone,
  onConfirm,
  onClose,
}: {
  title: string;
  description?: string;
  confirmLabel: string;
  tone: 'default' | 'destructive';
  onConfirm: (comment: string | undefined) => Promise<unknown>;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [comment, setComment] = useState('');
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const tooLong = comment.length > 1000;

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (tooLong) return;
    setPending(true);
    setError(null);
    try {
      await onConfirm(comment.trim() || undefined);
      onClose();
    } catch (caught) {
      setError(caught);
    } finally {
      setPending(false);
    }
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate className="space-y-4">
      <DialogHeader>
        <DialogTitle>{title}</DialogTitle>
        {description ? <DialogDescription>{description}</DialogDescription> : null}
      </DialogHeader>
      <Field
        label={t('hr.decision.comment')}
        description={t('hr.decision.commentHint')}
        error={tooLong ? t('hr.decision.commentTooLong') : undefined}
      >
        {(control) => (
          <Textarea
            {...control}
            rows={3}
            value={comment}
            onChange={(event) => setComment(event.target.value)}
          />
        )}
      </Field>
      {error ? (
        <p role="alert" className="rounded-md bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {errorMessage(error, t)}
        </p>
      ) : null}
      <DialogFooter>
        <Button type="button" variant="outline" disabled={pending} onClick={onClose}>
          {t('actions.cancel')}
        </Button>
        <Button
          type="submit"
          variant={tone === 'destructive' ? 'destructive' : 'default'}
          disabled={pending}
        >
          {pending ? t('actions.working') : confirmLabel}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Période lisible : « 1 févr. 2027 (après-midi) → 3 févr. 2027 (matin) ». */
export function LeavePeriod({
  request,
}: {
  request: { start_date: string; end_date: string; start_half_day: boolean; end_half_day: boolean };
}) {
  const { t } = useTranslation();
  const sameDay = request.start_date === request.end_date;
  if (sameDay) {
    const part = request.start_half_day
      ? t('leave.period.afternoon')
      : request.end_half_day
        ? t('leave.period.morning')
        : null;
    return (
      <span className="whitespace-nowrap tabular-nums">
        {formatDate(request.start_date)}
        {part ? <span className="text-muted-foreground"> ({part})</span> : null}
      </span>
    );
  }
  return (
    <span className="whitespace-nowrap tabular-nums">
      {formatDate(request.start_date)}
      {request.start_half_day ? (
        <span className="text-muted-foreground"> ({t('leave.period.afternoon')})</span>
      ) : null}
      {' → '}
      {formatDate(request.end_date)}
      {request.end_half_day ? (
        <span className="text-muted-foreground"> ({t('leave.period.morning')})</span>
      ) : null}
    </span>
  );
}

export const formatDays = (value: number) => formatNumber(value, { maximumFractionDigits: 1 });
