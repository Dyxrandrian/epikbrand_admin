import { useTranslation } from 'react-i18next';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { Invoice } from './invoices-api';

const STATUS_CLASS: Record<Invoice['status'], string> = {
  draft: 'border-border text-muted-foreground',
  sent: 'border-transparent bg-accent text-accent-foreground',
  overdue: 'border-transparent bg-danger-bg text-danger',
  paid: 'border-transparent bg-success-bg text-success',
  cancelled: 'border-border text-muted-foreground line-through',
};

/**
 * Statut lisible d'un document. Un devis envoyé affiche sa décision (accepté, refusé) ou son
 * expiration ; une facture en retard reste « en retard » même si le statut stocké est « envoyée ».
 */
export function InvoiceStatusBadge({
  doc,
}: {
  doc: Pick<
    Invoice,
    'type' | 'status' | 'accepted_at' | 'rejected_at' | 'is_expired' | 'is_overdue'
  >;
}) {
  const { t } = useTranslation();
  if (doc.type === 'quote' && doc.status === 'sent') {
    const state = doc.accepted_at
      ? 'accepted'
      : doc.rejected_at
        ? 'rejected'
        : doc.is_expired
          ? 'expired'
          : 'sent';
    return (
      <Badge
        variant="outline"
        className={cn(
          state === 'accepted' && 'border-transparent bg-success-bg text-success',
          state === 'rejected' && 'border-transparent bg-danger-bg text-danger',
          state === 'expired' && 'border-transparent bg-warning-bg text-warning',
          state === 'sent' && STATUS_CLASS.sent,
        )}
      >
        {t(`invoices.quoteState.${state}` as const)}
      </Badge>
    );
  }
  const status = doc.is_overdue ? 'overdue' : doc.status;
  return (
    <Badge variant="outline" className={STATUS_CLASS[status]}>
      {t(`invoices.status.${status}` as const)}
    </Badge>
  );
}

export function DocumentTypeLabel({ type }: { type: Invoice['type'] }) {
  const { t } = useTranslation();
  return <>{t(`invoices.types.${type}` as const)}</>;
}
