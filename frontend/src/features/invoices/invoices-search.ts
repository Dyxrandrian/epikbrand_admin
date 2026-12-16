import {
  readBoolean,
  readEnum,
  readListSearch,
  readText,
  type ListSearch,
} from '@/components/data/list-search';
import { DOCUMENT_STATUSES, type DocumentStatus } from './invoices-api';

/** Champs triables par l'API (InvoiceRepository.sortableFields). */
export const INVOICE_SORTABLE = [
  'issue_date',
  'due_date',
  'invoice_number',
  'total_ttc',
  'status',
  'created_at',
] as const;

/** Onglets de la liste : un type de document, ou tous. */
export const INVOICE_TABS = ['invoice', 'quote', 'credit_note', 'all'] as const;
export type InvoiceTab = (typeof INVOICE_TABS)[number];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const readDate = (value: unknown) => {
  const text = readText(value, 10);
  return text && DATE.test(text) ? text : undefined;
};
const readId = (value: unknown) => {
  const text = readText(value, 36);
  return text && UUID.test(text) ? text : undefined;
};

/** État de la liste de facturation dans l'URL (R21). */
export interface InvoicesSearch extends ListSearch {
  tab?: InvoiceTab;
  status?: DocumentStatus;
  client_id?: string;
  issue_from?: string;
  issue_to?: string;
  /** Factures émises non soldées. */
  unpaid?: boolean;
  overdue?: boolean;
}

export function validateInvoicesSearch(search: Record<string, unknown>): InvoicesSearch {
  return {
    ...readListSearch(search, INVOICE_SORTABLE),
    tab: readEnum(search.tab, INVOICE_TABS),
    status: readEnum(search.status, DOCUMENT_STATUSES),
    client_id: readId(search.client_id),
    issue_from: readDate(search.issue_from),
    issue_to: readDate(search.issue_to),
    unpaid: readBoolean(search.unpaid),
    overdue: readBoolean(search.overdue),
  };
}

/** Nouveau document : type, et client ou projet préremplis (depuis leur fiche). */
export interface NewInvoiceSearch {
  type?: 'invoice' | 'quote';
  client_id?: string;
  project_id?: string;
}

export function validateNewInvoiceSearch(search: Record<string, unknown>): NewInvoiceSearch {
  return {
    type: readEnum(search.type, ['invoice', 'quote'] as const),
    client_id: readId(search.client_id),
    project_id: readId(search.project_id),
  };
}
