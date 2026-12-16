import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { ApiError } from '@/api/api-error';
import { IDEMPOTENCY_HEADER } from '@/api/idempotency';
import type { components } from '@/api/schema';
import { unwrap, unwrapPage, unwrapVoid } from '@/api/unwrap';
import { DEFAULT_PER_PAGE } from '@/components/data/list-search';

type Schemas = components['schemas'];
export type Invoice = Schemas['Invoice'];
export type InvoiceDetail = Schemas['InvoiceDetail'];
export type InvoiceItem = Schemas['InvoiceItem'];
export type InvoicePayment = Schemas['InvoicePayment'];
export type LinkedDocument = Schemas['LinkedDocument'];
export type CurrencyTotals = Schemas['InvoiceCurrencyTotals'];
export type CreateInvoiceInput = Schemas['CreateInvoiceDto'];
export type UpdateInvoiceInput = Schemas['UpdateInvoiceDto'];
export type InvoiceItemInput = Schemas['InvoiceItemDto'];
export type CreatePaymentInput = Schemas['CreatePaymentDto'];
export type MarkPaidInput = Schemas['MarkPaidDto'];
export type SendInvoiceInput = Schemas['SendInvoiceDto'];
export type CreateCreditNoteInput = Schemas['CreateCreditNoteDto'];
export type ConvertQuoteInput = Schemas['ConvertQuoteDto'];
export type DuplicateInvoiceInput = Schemas['DuplicateInvoiceDto'];

export type DocumentType = Invoice['type'];
export type DocumentStatus = Invoice['status'];
export type PaymentMethod = InvoicePayment['method'];

export const DOCUMENT_TYPES = [
  'invoice',
  'quote',
  'credit_note',
] as const satisfies readonly DocumentType[];
export const DOCUMENT_STATUSES = [
  'draft',
  'sent',
  'overdue',
  'paid',
  'cancelled',
] as const satisfies readonly DocumentStatus[];
export const PAYMENT_METHODS = [
  'virement',
  'mobile_money',
  'especes',
  'cheque',
  'autre',
] as const satisfies readonly PaymentMethod[];

export interface InvoicesListParams {
  page?: number;
  per_page: number;
  q?: string;
  sort?: string;
  type?: DocumentType[];
  status?: DocumentStatus[];
  client_id?: string;
  project_id?: string;
  issue_from?: string;
  issue_to?: string;
  overdue?: boolean;
  unpaid?: boolean;
}

/** Clés de cache (R20). */
export const invoiceKeys = {
  all: ['invoices'] as const,
  lists: () => [...invoiceKeys.all, 'list'] as const,
  list: (params: InvoicesListParams) => [...invoiceKeys.lists(), params] as const,
  details: () => [...invoiceKeys.all, 'detail'] as const,
  detail: (id: string) => [...invoiceKeys.details(), id] as const,
  payments: (id: string) => [...invoiceKeys.detail(id), 'payments'] as const,
  documents: (id: string) => [...invoiceKeys.detail(id), 'documents'] as const,
};

/** En-tête d'idempotence d'un geste financier (R23) : une clé par intention de l'utilisateur. */
const idempotent = (key: string) =>
  ({ [IDEMPOTENCY_HEADER]: key }) as { 'Idempotency-Key': string };

/* ---------- Lectures ---------- */

export function useInvoicesList(
  params: Omit<InvoicesListParams, 'per_page'> & { per_page?: number },
) {
  const query = { ...params, per_page: params.per_page ?? DEFAULT_PER_PAGE };
  return useQuery({
    queryKey: invoiceKeys.list(query),
    queryFn: async () => unwrapPage(await api.GET('/invoices', { params: { query } })),
    placeholderData: keepPreviousData,
  });
}

export function useInvoice(id: string) {
  return useQuery({
    queryKey: invoiceKeys.detail(id),
    queryFn: async () => unwrap(await api.GET('/invoices/{id}', { params: { path: { id } } })),
  });
}

export function useInvoicePayments(id: string, enabled: boolean) {
  return useQuery({
    queryKey: invoiceKeys.payments(id),
    queryFn: async () =>
      unwrap(await api.GET('/invoices/{id}/payments', { params: { path: { id } } })),
    enabled,
  });
}

export function useLinkedDocuments(id: string) {
  return useQuery({
    queryKey: invoiceKeys.documents(id),
    queryFn: async () =>
      unwrap(await api.GET('/invoices/{id}/documents', { params: { path: { id } } })),
  });
}

/** PDF reçu avec l'en-tête Authorization (pas de lien direct possible) puis ouvert localement. */
export async function fetchInvoicePdf(id: string): Promise<Blob> {
  const { data, error, response } = await api.GET('/invoices/{id}/pdf', {
    params: { path: { id }, query: { inline: true } },
    parseAs: 'blob',
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  return data as Blob;
}

/* ---------- Écritures ---------- */

/**
 * Tout geste de facturation change les listes, les totaux, le client (factures impayées), le
 * projet (rentabilité) et les compteurs du menu (factures en retard).
 */
function useInvalidateInvoices() {
  const queryClient = useQueryClient();
  return (detail?: InvoiceDetail) => {
    if (detail) queryClient.setQueryData(invoiceKeys.detail(detail.id), detail);
    void queryClient.invalidateQueries({ queryKey: invoiceKeys.all });
    void queryClient.invalidateQueries({ queryKey: ['clients', 'detail'] });
    void queryClient.invalidateQueries({ queryKey: ['projects', 'detail'] });
    void queryClient.invalidateQueries({ queryKey: ['shell', 'counters'] });
  };
}

export function useCreateInvoice() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async (body: CreateInvoiceInput) => unwrap(await api.POST('/invoices', { body })),
    onSuccess: invalidate,
  });
}

export function useUpdateInvoice() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, body }: { id: string; body: UpdateInvoiceInput }) =>
      unwrap(await api.PATCH('/invoices/{id}', { params: { path: { id } }, body })),
    onSuccess: invalidate,
  });
}

export function useDeleteInvoice() {
  const queryClient = useQueryClient();
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/invoices/{id}', { params: { path: { id } } })),
    onSuccess: (_, id) => {
      queryClient.removeQueries({ queryKey: invoiceKeys.detail(id) });
      invalidate();
    },
  });
}

/** Émission, annulation, acceptation et refus : sans corps, le serveur verrouille le document. */
export type InvoiceTransition = 'issue' | 'cancel' | 'accept' | 'reject';

export function useInvoiceTransition() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, action }: { id: string; action: InvoiceTransition }) => {
      const path = { params: { path: { id } } };
      switch (action) {
        case 'issue':
          return unwrap(await api.POST('/invoices/{id}/issue', path));
        case 'cancel':
          return unwrap(await api.POST('/invoices/{id}/cancel', path));
        case 'accept':
          return unwrap(await api.POST('/invoices/{id}/accept', path));
        case 'reject':
          return unwrap(await api.POST('/invoices/{id}/reject', path));
      }
    },
    onSuccess: invalidate,
  });
}

export function useRecordPayment() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: CreatePaymentInput }) =>
      unwrap(
        await api.POST('/invoices/{id}/payments', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (result) => invalidate(result.invoice),
  });
}

export function useMarkPaid() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: MarkPaidInput }) =>
      unwrap(
        await api.POST('/invoices/{id}/mark-paid', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (result) => invalidate(result.invoice),
  });
}

export function useDeletePayment() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, paymentId }: { id: string; paymentId: string }) =>
      unwrapVoid(
        await api.DELETE('/invoices/{id}/payments/{paymentId}', {
          params: { path: { id, paymentId } },
        }),
      ),
    onSuccess: () => invalidate(),
  });
}

export function useSendInvoice() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: SendInvoiceInput }) =>
      unwrap(
        await api.POST('/invoices/{id}/send', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (result) => invalidate(result),
  });
}

export function useCreateCreditNote() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({
      id,
      key,
      body,
    }: {
      id: string;
      key: string;
      body: CreateCreditNoteInput;
    }) =>
      unwrap(
        await api.POST('/invoices/{id}/credit-notes', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useConvertQuote() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({ id, key, body }: { id: string; key: string; body: ConvertQuoteInput }) =>
      unwrap(
        await api.POST('/invoices/{id}/convert', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

export function useDuplicateInvoice() {
  const invalidate = useInvalidateInvoices();
  return useMutation({
    mutationFn: async ({
      id,
      key,
      body,
    }: {
      id: string;
      key: string;
      body: DuplicateInvoiceInput;
    }) =>
      unwrap(
        await api.POST('/invoices/{id}/duplicate', {
          params: { path: { id }, header: idempotent(key) },
          body,
        }),
      ),
    onSuccess: (detail) => invalidate(detail),
  });
}

/* ---------- Règles d'affichage (miroir des règles du serveur, le serveur reste juge) ---------- */

export function documentLabel(doc: Pick<Invoice, 'invoice_number'>, draftLabel: string): string {
  return doc.invoice_number ?? draftLabel;
}

export function availableActions(doc: InvoiceDetail) {
  const draft = doc.status === 'draft';
  const cancelled = doc.status === 'cancelled';
  const issued = !draft && !cancelled;
  const isInvoice = doc.type === 'invoice';
  const isQuote = doc.type === 'quote';
  const open = isInvoice && (doc.status === 'sent' || doc.status === 'overdue');
  const decided = doc.accepted_at !== null || doc.rejected_at !== null;
  return {
    edit: !cancelled,
    /** Brouillon : tout ; émis : échéance, validité, notes, conditions, pied de page, projet. */
    editLocked: issued,
    remove: draft,
    issue: draft,
    send: !cancelled,
    pdf: true,
    pay: open && doc.balance_due > 0,
    creditNote: isInvoice && issued,
    cancel:
      issued &&
      doc.type !== 'credit_note' &&
      (!isInvoice || (doc.amount_paid === 0 && doc.credited_total === 0 && doc.status !== 'paid')),
    accept: isQuote && doc.status === 'sent' && doc.accepted_at === null && !doc.is_expired,
    reject: isQuote && doc.status === 'sent' && doc.rejected_at === null,
    convert: isQuote && issued && doc.rejected_at === null && !doc.is_expired,
    duplicate: doc.type !== 'credit_note',
    decided,
  };
}
