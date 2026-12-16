import { useState } from 'react';
import { getRouteApi, Link, useNavigate } from '@tanstack/react-router';
import {
  ArrowLeft,
  Ban,
  Check,
  Copy,
  FileDown,
  FileMinus2,
  FileOutput,
  Mail,
  MoreHorizontal,
  Pencil,
  Send,
  Trash2,
  Wallet,
  X,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { DetailList } from '@/components/data/preview-panel';
import { Page } from '@/components/page';
import { Section } from '@/components/section';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useCan } from '@/features/auth';
import { FavoriteButton } from '@/features/shortcuts';
import { formatDate, formatDateTime, formatMoney, formatNumber, formatPercent } from '@/lib/format';
import { cn } from '@/lib/utils';
import { DocumentTypeLabel, InvoiceStatusBadge } from './invoice-badges';
import {
  ConvertQuoteDialog,
  CreditNoteDialog,
  DuplicateDialog,
  PaymentDialog,
  PdfDialog,
  SendInvoiceDialog,
} from './invoice-dialogs';
import {
  availableActions,
  useDeleteInvoice,
  useDeletePayment,
  useInvoice,
  useInvoicePayments,
  useInvoiceTransition,
  useLinkedDocuments,
  type InvoiceDetail,
  type InvoicePayment,
  type InvoiceTransition,
  type LinkedDocument,
} from './invoices-api';

const route = getRouteApi('/app/invoices/$invoiceId');

type DialogName =
  | 'issue'
  | 'cancel'
  | 'remove'
  | 'accept'
  | 'reject'
  | 'send'
  | 'pay'
  | 'payFull'
  | 'creditNote'
  | 'convert'
  | 'duplicate'
  | 'pdf';

/** Fiche d'un devis, d'une facture ou d'un avoir : montants, lignes, paiements, documents liés. */
export function InvoicePage() {
  const { t } = useTranslation();
  const { invoiceId } = route.useParams();
  const invoice = useInvoice(invoiceId);
  const doc = invoice.data;

  const title = doc ? (doc.invoice_number ?? t('invoices.draftNumber')) : t('invoices.sheet');

  return (
    <Page
      title={title}
      description={doc ? doc.client_details.company_name : undefined}
      actions={
        doc ? (
          <div className="flex items-center gap-2">
            <FavoriteButton type="invoice" id={invoiceId} />
            <InvoiceActionBar doc={doc} />
          </div>
        ) : null
      }
    >
      <Button asChild variant="ghost" size="sm" className="-mt-4">
        <Link to="/invoices" search={{ tab: doc?.type ?? 'invoice' }}>
          <ArrowLeft />
          {t('invoices.backToList')}
        </Link>
      </Button>
      {invoice.isPending ? (
        <LoadingState />
      ) : invoice.isError ? (
        <ErrorState error={invoice.error} onRetry={() => void invoice.refetch()} />
      ) : (
        <InvoiceBody doc={invoice.data} />
      )}
    </Page>
  );
}

/* ---------- Actions ---------- */

function InvoiceActionBar({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState<DialogName | null>(null);
  const transition = useInvoiceTransition();
  const remove = useDeleteInvoice();
  const actions = availableActions(doc);
  const name = doc.invoice_number ?? t('invoices.draftNumber');
  const typeLabel = t(`invoices.types.${doc.type}` as const);
  const total = formatMoney(doc.total_ttc, doc.currency);

  const can = {
    edit: useCan('PATCH /invoices/{id}'),
    remove: useCan('DELETE /invoices/{id}'),
    issue: useCan('POST /invoices/{id}/issue'),
    cancel: useCan('POST /invoices/{id}/cancel'),
    accept: useCan('POST /invoices/{id}/accept'),
    reject: useCan('POST /invoices/{id}/reject'),
    send: useCan('POST /invoices/{id}/send'),
    pay: useCan('POST /invoices/{id}/payments'),
    markPaid: useCan('POST /invoices/{id}/mark-paid'),
    creditNote: useCan('POST /invoices/{id}/credit-notes'),
    convert: useCan('POST /invoices/{id}/convert'),
    duplicate: useCan('POST /invoices/{id}/duplicate'),
    pdf: useCan('GET /invoices/{id}/pdf'),
  };

  const open = (name: DialogName) => setDialog(name);
  const close = (next: boolean) => {
    if (!next) setDialog(null);
  };

  const runTransition = async (action: InvoiceTransition, message: string) => {
    const updated = await transition.mutateAsync({ id: doc.id, action });
    toast.success(
      action === 'issue'
        ? t('invoices.actions.issued', { number: updated.invoice_number ?? '' })
        : message,
    );
  };

  const showEdit = actions.edit && can.edit;
  const more = [
    actions.duplicate && can.duplicate,
    actions.creditNote && can.creditNote,
    actions.pay && can.markPaid,
    actions.cancel && can.cancel,
    actions.remove && can.remove,
  ].some(Boolean);

  return (
    <div className="flex flex-wrap items-center gap-2">
      {actions.issue && can.issue ? (
        <Button onClick={() => open('issue')}>
          <Send />
          {t('invoices.actions.issue')}
        </Button>
      ) : null}
      {actions.pay && can.pay ? (
        <Button onClick={() => open('pay')}>
          <Wallet />
          {t('invoices.actions.pay')}
        </Button>
      ) : null}
      {actions.accept && can.accept ? (
        <Button onClick={() => open('accept')}>
          <Check />
          {t('invoices.actions.accept')}
        </Button>
      ) : null}
      {actions.convert && can.convert ? (
        <Button variant={actions.accept ? 'outline' : 'default'} onClick={() => open('convert')}>
          <FileOutput />
          {t('invoices.actions.convert')}
        </Button>
      ) : null}
      {actions.reject && can.reject ? (
        <Button variant="outline" onClick={() => open('reject')}>
          <X />
          {t('invoices.actions.reject')}
        </Button>
      ) : null}
      {actions.send && can.send ? (
        <Button variant="outline" onClick={() => open('send')}>
          <Mail />
          {t('invoices.actions.send')}
        </Button>
      ) : null}
      {actions.pdf && can.pdf ? (
        <Button variant="outline" onClick={() => open('pdf')}>
          <FileDown />
          {t('invoices.actions.pdf')}
        </Button>
      ) : null}
      {showEdit ? (
        <Button asChild variant="outline">
          <Link to="/invoices/$invoiceId/edit" params={{ invoiceId: doc.id }}>
            <Pencil />
            {t('invoices.actions.edit')}
          </Link>
        </Button>
      ) : null}
      {more ? (
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button variant="outline" size="icon" aria-label={t('invoices.actions.more', { name })}>
              <MoreHorizontal />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {actions.pay && can.markPaid ? (
              <DropdownMenuItem onSelect={() => open('payFull')}>
                <Check />
                {t('invoices.actions.markPaid')}
              </DropdownMenuItem>
            ) : null}
            {actions.creditNote && can.creditNote ? (
              <DropdownMenuItem onSelect={() => open('creditNote')}>
                <FileMinus2 />
                {t('invoices.actions.creditNote')}
              </DropdownMenuItem>
            ) : null}
            {actions.duplicate && can.duplicate ? (
              <DropdownMenuItem onSelect={() => open('duplicate')}>
                <Copy />
                {t('invoices.actions.duplicate')}
              </DropdownMenuItem>
            ) : null}
            {(actions.cancel && can.cancel) || (actions.remove && can.remove) ? (
              <DropdownMenuSeparator />
            ) : null}
            {actions.cancel && can.cancel ? (
              <DropdownMenuItem variant="destructive" onSelect={() => open('cancel')}>
                <Ban />
                {t('invoices.actions.cancel')}
              </DropdownMenuItem>
            ) : null}
            {actions.remove && can.remove ? (
              <DropdownMenuItem variant="destructive" onSelect={() => open('remove')}>
                <Trash2 />
                {t('invoices.actions.remove')}
              </DropdownMenuItem>
            ) : null}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}

      <ConfirmDialog
        open={dialog === 'issue'}
        onOpenChange={close}
        title={t('invoices.actions.issueTitle', { type: typeLabel })}
        description={t('invoices.actions.issueDescription', {
          client: doc.client_details.company_name,
          total,
        })}
        confirmLabel={t('invoices.actions.issue')}
        onConfirm={() => runTransition('issue', '')}
      />
      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={close}
        title={t('invoices.actions.cancelTitle', { name })}
        description={t('invoices.actions.cancelDescription')}
        confirmLabel={t('invoices.actions.cancel')}
        tone="destructive"
        onConfirm={() => runTransition('cancel', t('invoices.actions.cancelled', { name }))}
      />
      <ConfirmDialog
        open={dialog === 'accept'}
        onOpenChange={close}
        title={t('invoices.actions.acceptTitle', { name })}
        description={t('invoices.actions.acceptDescription')}
        confirmLabel={t('invoices.actions.accept')}
        onConfirm={() => runTransition('accept', t('invoices.actions.accepted', { name }))}
      />
      <ConfirmDialog
        open={dialog === 'reject'}
        onOpenChange={close}
        title={t('invoices.actions.rejectTitle', { name })}
        description={t('invoices.actions.rejectDescription')}
        confirmLabel={t('invoices.actions.reject')}
        tone="destructive"
        onConfirm={() => runTransition('reject', t('invoices.actions.rejected', { name }))}
      />
      <ConfirmDialog
        open={dialog === 'remove'}
        onOpenChange={close}
        title={t('invoices.actions.removeTitle', { type: typeLabel })}
        description={t('invoices.actions.removeDescription')}
        confirmLabel={t('invoices.actions.remove')}
        tone="destructive"
        onConfirm={async () => {
          await remove.mutateAsync(doc.id);
          toast.success(t('invoices.actions.removed'));
          void navigate({ to: '/invoices', search: { tab: doc.type } });
        }}
      />
      <SendInvoiceDialog doc={doc} open={dialog === 'send'} onOpenChange={close} />
      <PaymentDialog doc={doc} mode="partial" open={dialog === 'pay'} onOpenChange={close} />
      <PaymentDialog doc={doc} mode="full" open={dialog === 'payFull'} onOpenChange={close} />
      <CreditNoteDialog doc={doc} open={dialog === 'creditNote'} onOpenChange={close} />
      <ConvertQuoteDialog doc={doc} open={dialog === 'convert'} onOpenChange={close} />
      <DuplicateDialog doc={doc} open={dialog === 'duplicate'} onOpenChange={close} />
      <PdfDialog doc={doc} open={dialog === 'pdf'} onOpenChange={close} />
    </div>
  );
}

/* ---------- Contenu ---------- */

function InvoiceBody({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, doc.currency);
  const isInvoice = doc.type === 'invoice';
  const isQuote = doc.type === 'quote';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <DocumentTypeLabel type={doc.type} />
        <InvoiceStatusBadge doc={doc} />
        {doc.source ? (
          <span className="text-muted-foreground">
            {t('invoices.detail.from')}{' '}
            <Link
              to="/invoices/$invoiceId"
              params={{ invoiceId: doc.source.id }}
              className="font-medium text-foreground underline-offset-4 hover:underline"
            >
              {t(`invoices.types.${doc.source.type}` as const)}{' '}
              {doc.source.invoice_number ?? t('invoices.draftNumber')}
            </Link>
          </span>
        ) : null}
      </div>

      {doc.status === 'draft' ? (
        <p className="rounded-md bg-warning-bg px-3 py-2 text-sm text-warning">
          {t(
            doc.type === 'credit_note'
              ? 'invoices.detail.draftCreditNote'
              : 'invoices.detail.draftHint',
          )}
        </p>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Amount label={t('invoices.fields.totalTtc')} value={money(doc.total_ttc)} />
        {isInvoice ? (
          <>
            <Amount label={t('invoices.totals.paid')} value={money(doc.amount_paid)} />
            <Amount label={t('invoices.totals.credited')} value={money(doc.credited_total)} />
            <Amount
              label={t('invoices.fields.balanceDue')}
              value={money(doc.balance_due)}
              tone={doc.balance_due === 0 ? 'success' : doc.is_overdue ? 'danger' : undefined}
            />
          </>
        ) : null}
        {isInvoice && doc.refund_due > 0 ? (
          <Amount
            label={t('invoices.detail.refundDue')}
            value={money(doc.refund_due)}
            tone="warning"
          />
        ) : null}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Section title={t('invoices.detail.dates')}>
          <DetailList
            items={[
              { label: t('invoices.fields.issueDate'), value: formatDate(doc.issue_date) },
              ...(isQuote
                ? [{ label: t('invoices.fields.validUntil'), value: formatDate(doc.valid_until) }]
                : isInvoice
                  ? [{ label: t('invoices.fields.dueDate'), value: formatDate(doc.due_date) }]
                  : []),
              ...(doc.sent_at
                ? [{ label: t('invoices.detail.sentAt'), value: formatDateTime(doc.sent_at) }]
                : []),
              ...(doc.paid_at
                ? [{ label: t('invoices.detail.paidAt'), value: formatDate(doc.paid_at) }]
                : []),
              ...(doc.accepted_at
                ? [
                    {
                      label: t('invoices.detail.acceptedAt'),
                      value: formatDateTime(doc.accepted_at),
                    },
                  ]
                : []),
              ...(doc.rejected_at
                ? [
                    {
                      label: t('invoices.detail.rejectedAt'),
                      value: formatDateTime(doc.rejected_at),
                    },
                  ]
                : []),
              ...(doc.project
                ? [
                    {
                      label: t('invoices.fields.project'),
                      value: (
                        <Link
                          to="/projects/$projectId"
                          params={{ projectId: doc.project.id }}
                          className="underline-offset-4 hover:underline"
                        >
                          {doc.project.title}
                        </Link>
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </Section>
        <Section title={t('invoices.detail.parties')}>
          <div className="grid gap-4 sm:grid-cols-2">
            <Party
              title={t('invoices.detail.seller')}
              lines={[
                doc.seller.name,
                doc.seller.address,
                doc.seller.phone,
                doc.seller.nif ? `NIF ${doc.seller.nif}` : null,
                doc.seller.stat ? `STAT ${doc.seller.stat}` : null,
                doc.seller.rcs ? `RCS ${doc.seller.rcs}` : null,
              ]}
            />
            <Party
              title={t('invoices.detail.client')}
              link={{ clientId: doc.client_id }}
              lines={[
                doc.client_details.company_name,
                doc.client_details.contact_name,
                doc.client_details.email,
                doc.client_details.phone,
                doc.client_details.address,
                doc.client_details.nif ? `NIF ${doc.client_details.nif}` : null,
                doc.client_details.stat ? `STAT ${doc.client_details.stat}` : null,
              ]}
            />
          </div>
          {doc.status === 'draft' ? (
            <p className="text-xs text-muted-foreground">{t('invoices.detail.snapshotHint')}</p>
          ) : null}
        </Section>
      </div>

      <Section title={t('invoices.editor.lines')}>
        <ItemsTable doc={doc} />
        <div className="ml-auto max-w-sm">
          <dl className="space-y-1 text-sm">
            <TotalRow label={t('invoices.totalsBox.subtotal')} value={money(doc.subtotal_ht)} />
            {doc.discount_amount > 0 ? (
              <TotalRow
                label={
                  doc.discount_type === 'percent'
                    ? t('invoices.detail.discountPercent', {
                        percent: formatNumber(doc.discount_value),
                      })
                    : t('invoices.totalsBox.discount')
                }
                value={`− ${money(doc.discount_amount)}`}
              />
            ) : null}
            <TotalRow label={t('invoices.totalsBox.totalHt')} value={money(doc.total_ht)} />
            {doc.vat_breakdown.map((group) => (
              <TotalRow
                key={group.rate}
                muted
                label={t('invoices.totalsBox.vatAt', {
                  rate: formatPercent(group.rate),
                  base: money(group.base_ht),
                })}
                value={money(group.vat)}
              />
            ))}
            <div className="flex items-baseline justify-between border-t border-border pt-2 text-base font-semibold">
              <dt>{t('invoices.totalsBox.totalTtc')}</dt>
              <dd className="tabular-nums">{money(doc.total_ttc)}</dd>
            </div>
          </dl>
        </div>
      </Section>

      {isInvoice ? <PaymentsSection doc={doc} /> : null}
      <LinkedDocumentsSection doc={doc} />

      {doc.notes || doc.payment_terms || doc.footer ? (
        <Section title={t('invoices.editor.texts')}>
          <DetailList
            items={[
              ...(doc.notes
                ? [{ label: t('invoices.fields.notes'), value: <Multiline text={doc.notes} /> }]
                : []),
              ...(doc.payment_terms
                ? [
                    {
                      label: t('invoices.fields.paymentTerms'),
                      value: <Multiline text={doc.payment_terms} />,
                    },
                  ]
                : []),
              ...(doc.footer
                ? [{ label: t('invoices.fields.footer'), value: <Multiline text={doc.footer} /> }]
                : []),
            ]}
          />
        </Section>
      ) : null}
    </div>
  );
}

function Amount({
  label,
  value,
  tone,
}: {
  label: string;
  value: string;
  tone?: 'success' | 'danger' | 'warning';
}) {
  return (
    <div className="rounded-lg border border-border bg-card p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p
        className={cn(
          'mt-1 text-lg font-semibold tabular-nums',
          tone === 'success' && 'text-success',
          tone === 'danger' && 'text-danger',
          tone === 'warning' && 'text-warning',
        )}
      >
        {value}
      </p>
    </div>
  );
}

function TotalRow({ label, value, muted }: { label: string; value: string; muted?: boolean }) {
  return (
    <div
      className={cn('flex items-baseline justify-between gap-4', muted && 'text-muted-foreground')}
    >
      <dt>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function Multiline({ text }: { text: string }) {
  return <span className="whitespace-pre-line">{text}</span>;
}

function Party({
  title,
  lines,
  link,
}: {
  title: string;
  lines: readonly (string | null | undefined)[];
  link?: { clientId: string };
}) {
  const [first, ...rest] = lines.filter((line): line is string => Boolean(line));
  return (
    <div className="space-y-1 text-sm">
      <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">{title}</p>
      {first ? (
        link ? (
          <Link
            to="/clients/$clientId"
            params={{ clientId: link.clientId }}
            className="font-medium underline-offset-4 hover:underline"
          >
            {first}
          </Link>
        ) : (
          <p className="font-medium">{first}</p>
        )
      ) : null}
      {rest.map((line) => (
        <p key={line} className="whitespace-pre-line text-muted-foreground">
          {line}
        </p>
      ))}
    </div>
  );
}

function ItemsTable({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const money = (value: number) => formatMoney(value, doc.currency);
  if (doc.items.length === 0) {
    return <p className="text-sm text-muted-foreground">{t('invoices.lines.empty')}</p>;
  }
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-sm">
        <thead>
          <tr className="border-b border-border text-left text-xs text-muted-foreground">
            <th scope="col" className="py-2 pr-3 font-medium">
              {t('invoices.lines.description')}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {t('invoices.lines.quantity')}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {t('invoices.lines.unitPrice')}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {t('invoices.lines.vat')}
            </th>
            <th scope="col" className="px-3 py-2 text-right font-medium">
              {t('invoices.lines.discount')}
            </th>
            <th scope="col" className="py-2 pl-3 text-right font-medium">
              {t('invoices.lines.lineTotal')}
            </th>
          </tr>
        </thead>
        <tbody>
          {doc.items.map((item) => (
            <tr key={item.id} className="border-b border-border last:border-0">
              <td className="py-2 pr-3 align-top whitespace-pre-line">{item.description}</td>
              <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">
                {formatNumber(item.quantity)}
                {item.unit ? ` ${item.unit}` : ''}
              </td>
              <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">
                {money(item.unit_price)}
              </td>
              <td className="px-3 py-2 text-right align-top tabular-nums">
                {formatPercent(item.vat_rate)}
              </td>
              <td className="px-3 py-2 text-right align-top tabular-nums whitespace-nowrap">
                {item.discount_amount > 0 ? `− ${money(item.discount_amount)}` : '—'}
              </td>
              <td className="py-2 pl-3 text-right align-top font-medium tabular-nums whitespace-nowrap">
                {money(item.total_ht)}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/* ---------- Paiements ---------- */

function PaymentsSection({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const issued = doc.status !== 'draft';
  const payments = useInvoicePayments(doc.id, issued);
  const canDelete = useCan('DELETE /invoices/{id}/payments/{paymentId}');
  const deletePayment = useDeletePayment();
  const [toDelete, setToDelete] = useState<InvoicePayment | null>(null);
  const money = (value: number) => formatMoney(value, doc.currency);

  return (
    <Section title={t('invoices.payments.title')} description={t('invoices.payments.description')}>
      {!issued ? (
        <p className="text-sm text-muted-foreground">{t('invoices.payments.draft')}</p>
      ) : payments.isPending ? (
        <LoadingState rows={2} />
      ) : payments.isError ? (
        <ErrorState error={payments.error} onRetry={() => void payments.refetch()} />
      ) : payments.data.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('invoices.payments.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {payments.data.map((payment) => (
            <li
              key={payment.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5"
            >
              <div className="min-w-0 space-y-0.5 text-sm">
                <p className="font-medium tabular-nums">{money(payment.amount)}</p>
                <p className="text-xs text-muted-foreground">
                  {[
                    formatDate(payment.paid_at),
                    t(`invoices.methods.${payment.method}` as const),
                    payment.reference,
                    payment.creator?.name,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </p>
                {payment.notes ? (
                  <p className="text-xs text-muted-foreground">{payment.notes}</p>
                ) : null}
              </div>
              {canDelete ? (
                <Button
                  variant="ghost"
                  size="icon-sm"
                  aria-label={t('invoices.payments.delete', { amount: money(payment.amount) })}
                  onClick={() => setToDelete(payment)}
                >
                  <Trash2 />
                </Button>
              ) : null}
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog
        open={toDelete !== null}
        onOpenChange={(open) => !open && setToDelete(null)}
        title={t('invoices.payments.deleteTitle', {
          amount: toDelete ? money(toDelete.amount) : '',
        })}
        description={t('invoices.payments.deleteDescription')}
        confirmLabel={t('invoices.payments.deleteConfirm')}
        tone="destructive"
        onConfirm={async () => {
          if (!toDelete) return;
          await deletePayment.mutateAsync({ id: doc.id, paymentId: toDelete.id });
          toast.success(t('invoices.payments.deleted'));
        }}
      />
    </Section>
  );
}

/* ---------- Documents liés ---------- */

function LinkedDocumentsSection({ doc }: { doc: InvoiceDetail }) {
  const { t } = useTranslation();
  const documents = useLinkedDocuments(doc.id);
  const all: { doc: LinkedDocument; relation: 'source' | 'derived' }[] = documents.data
    ? [
        ...(documents.data.source
          ? [{ doc: documents.data.source, relation: 'source' as const }]
          : []),
        ...documents.data.derived.map((item) => ({ doc: item, relation: 'derived' as const })),
      ]
    : [];

  return (
    <Section title={t('invoices.linked.title')} description={t('invoices.linked.description')}>
      {documents.isPending ? (
        <LoadingState rows={2} />
      ) : documents.isError ? (
        <ErrorState error={documents.error} onRetry={() => void documents.refetch()} />
      ) : all.length === 0 ? (
        <p className="text-sm text-muted-foreground">{t('invoices.linked.empty')}</p>
      ) : (
        <ul className="divide-y divide-border">
          {all.map(({ doc: linked, relation }) => (
            <li
              key={linked.id}
              className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-sm"
            >
              <div className="min-w-0">
                <Link
                  to="/invoices/$invoiceId"
                  params={{ invoiceId: linked.id }}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {t(`invoices.types.${linked.type}` as const)}{' '}
                  {linked.invoice_number ?? t('invoices.draftNumber')}
                </Link>
                <p className="text-xs text-muted-foreground">
                  {t(`invoices.linked.${relation}` as const)} · {formatDate(linked.issue_date)} ·{' '}
                  {t(`invoices.status.${linked.status}` as const)}
                </p>
              </div>
              <span className="tabular-nums">{formatMoney(linked.total_ttc, linked.currency)}</span>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}
