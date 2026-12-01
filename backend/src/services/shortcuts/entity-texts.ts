import { moneyText } from '../../jobs/job-helpers.js';
import type {
  ArticleSummary, ClientSummary, ExpenseSummary, FileSummary, InvoiceSummary,
  ProjectSummary, TaskSummary, UserSummary,
} from '../../repository/summaries.js';

export interface EntryText {
  title: string;
  subtitle: string | null;
}

const PROJECT_STATUS: Record<string, string> = { pending: 'En attente', ongoing: 'En cours', delivered: 'Livré' };
const TASK_STATUS: Record<string, string> = { todo: 'À faire', in_progress: 'En cours', review: 'En revue', done: 'Terminée' };
const INVOICE_TYPE: Record<string, string> = { quote: 'Devis', invoice: 'Facture', credit_note: 'Avoir' };
const INVOICE_STATUS: Record<string, string> = {
  draft: 'Brouillon', sent: 'Envoyée', paid: 'Payée', overdue: 'En retard', cancelled: 'Annulée',
};
const EXPENSE_STATUS: Record<string, string> = { pending: 'En attente', paid: 'Payée', cancelled: 'Annulée' };
const FILE_PURPOSE: Record<string, string> = { attachment: 'Pièce jointe', receipt: 'Justificatif' };

const label = (dictionary: Record<string, string>, key: string): string => dictionary[key] ?? key;
const joinParts = (parts: ReadonlyArray<string | null | undefined>): string | null =>
  parts.filter((part): part is string => !!part).join(' · ') || null;

export function sizeText(bytes: number): string {
  if (bytes < 1024) return `${bytes} o`;
  if (bytes < 1_048_576) return `${Math.round(bytes / 1024)} Ko`;
  return `${(bytes / 1_048_576).toFixed(1).replace('.', ',')} Mo`;
}

export const clientText = (r: ClientSummary): EntryText => ({
  title: r.companyName,
  subtitle: joinParts([r.contactName, r.email]),
});

export const projectText = (r: ProjectSummary): EntryText => ({
  title: r.title,
  subtitle: joinParts([r.clientName, label(PROJECT_STATUS, r.status)]),
});

export const taskText = (r: TaskSummary): EntryText => ({
  title: r.title,
  subtitle: joinParts([r.projectTitle, label(TASK_STATUS, r.status)]),
});

export const invoiceText = (r: InvoiceSummary): EntryText => {
  const type = label(INVOICE_TYPE, r.type);
  return {
    title: r.invoiceNumber ?? `${type} (brouillon)`,
    subtitle: joinParts([
      r.invoiceNumber ? type : null,
      r.clientName,
      moneyText(r.totalTtc, r.currency),
      label(INVOICE_STATUS, r.status),
    ]),
  };
};

export const expenseText = (r: ExpenseSummary, currency: string): EntryText => ({
  title: r.title,
  subtitle: joinParts([r.supplierName, moneyText(r.amountTtc, currency), label(EXPENSE_STATUS, r.status)]),
});

export const articleText = (r: ArticleSummary): EntryText => ({
  title: r.title,
  subtitle: r.sectionName,
});

export const userText = (r: UserSummary): EntryText => ({
  title: r.name,
  subtitle: joinParts([r.jobTitle, r.email, r.isActive ? null : 'Désactivé']),
});

export const fileText = (r: FileSummary): EntryText => ({
  title: r.fileName,
  subtitle: joinParts([label(FILE_PURPOSE, r.purpose), sizeText(Number(r.fileSize))]),
});