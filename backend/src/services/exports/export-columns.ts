import { toClient } from '../../mapper/crm.mapper.js';
import { toExpense } from '../../mapper/expense.mapper.js';
import { toInvoice } from '../../mapper/invoice.mapper.js';
import { toSalary } from '../../mapper/payroll.mapper.js';
import { toProject } from '../../mapper/project.mapper.js';
import { toTask } from '../../mapper/task.mapper.js';
import type { ExportColumn } from './export-formats.js';
import { LABELS, label } from './export-labels.js';

type ClientRow = ReturnType<typeof toClient>;
type ProjectRow = ReturnType<typeof toProject>;
type TaskRow = ReturnType<typeof toTask>;
type InvoiceRow = ReturnType<typeof toInvoice>;
type ExpenseRow = ReturnType<typeof toExpense>;
type SalaryRow = ReturnType<typeof toSalary>;

export const CLIENT_COLUMNS: ExportColumn<ClientRow>[] = [
  { header: 'Entreprise', kind: 'text', width: 32, value: (r) => r.company_name },
  { header: 'Contact', kind: 'text', width: 24, value: (r) => r.contact_name },
  { header: 'E-mail', kind: 'text', width: 28, value: (r) => r.email },
  { header: 'Téléphone', kind: 'text', value: (r) => r.phone },
  { header: 'Adresse', kind: 'text', width: 36, value: (r) => r.address },
  { header: 'NIF', kind: 'text', value: (r) => r.nif },
  { header: 'STAT', kind: 'text', value: (r) => r.stat },
  { header: 'Archivé le', kind: 'datetime', value: (r) => r.archived_at },
  { header: 'Créé le', kind: 'datetime', value: (r) => r.created_at },
  { header: 'Modifié le', kind: 'datetime', value: (r) => r.updated_at },
];

/** Le budget n'est exporté que pour admin et manager (il n'est de toute façon pas dans la liste d'un collaborateur). */
export function projectColumns(includeBudget: boolean): ExportColumn<ProjectRow>[] {
  const columns: ExportColumn<ProjectRow>[] = [
    { header: 'Titre', kind: 'text', width: 34, value: (r) => r.title },
    { header: 'Client', kind: 'text', width: 28, value: (r) => r.client?.company_name },
    { header: 'Statut', kind: 'text', value: (r) => label(LABELS.projectStatus, r.status) },
    { header: 'Échéance', kind: 'date', value: (r) => r.deadline },
    { header: 'En retard', kind: 'bool', width: 11, value: (r) => r.is_overdue },
    { header: 'Avancement (%)', kind: 'integer', width: 15, value: (r) => r.progress },
    { header: 'Tâches', kind: 'integer', width: 10, value: (r) => r.tasks_summary?.total },
    { header: 'Tâches terminées', kind: 'integer', width: 17, value: (r) => r.tasks_summary?.done },
  ];
  if (includeBudget) {
    columns.splice(4, 0, { header: 'Budget HT', kind: 'money', value: (r) => r.budget_ht });
  }
  columns.push(
    { header: 'Archivé le', kind: 'datetime', value: (r) => r.archived_at },
    { header: 'Créé le', kind: 'datetime', value: (r) => r.created_at },
  );
  return columns;
}

export const TASK_COLUMNS: ExportColumn<TaskRow>[] = [
  { header: 'Titre', kind: 'text', width: 40, value: (r) => r.title },
  { header: 'Projet', kind: 'text', width: 28, value: (r) => r.project?.title },
  { header: 'Statut', kind: 'text', value: (r) => label(LABELS.taskStatus, r.status) },
  { header: 'Priorité', kind: 'text', value: (r) => label(LABELS.taskPriority, r.priority) },
  { header: 'Responsables', kind: 'text', width: 30, value: (r) => r.assignees.map((a) => a.name).join(', ') },
  { header: 'Étiquettes', kind: 'text', width: 24, value: (r) => r.labels.map((l) => l.name).join(', ') },
  { header: 'Début', kind: 'datetime', value: (r) => r.start_date },
  { header: 'Échéance', kind: 'datetime', value: (r) => r.end_date },
  { header: 'En retard', kind: 'bool', width: 11, value: (r) => r.is_overdue },
  { header: 'Avancement (%)', kind: 'integer', width: 15, value: (r) => r.progress },
  { header: 'Sous-tâches', kind: 'integer', width: 12, value: (r) => r.subtasks_summary.total },
  { header: 'Sous-tâches terminées', kind: 'integer', width: 21, value: (r) => r.subtasks_summary.done },
  { header: 'Terminée le', kind: 'datetime', value: (r) => r.completed_at },
  { header: 'Archivée le', kind: 'datetime', value: (r) => r.archived_at },
  { header: 'Créée le', kind: 'datetime', value: (r) => r.created_at },
];

export const INVOICE_COLUMNS: ExportColumn<InvoiceRow>[] = [
  { header: 'Numéro', kind: 'text', value: (r) => r.invoice_number },
  { header: 'Type', kind: 'text', value: (r) => label(LABELS.invoiceType, r.type) },
  { header: 'Statut', kind: 'text', value: (r) => label(LABELS.invoiceStatus, r.status) },
  { header: 'Client', kind: 'text', width: 30, value: (r) => r.client?.company_name },
  { header: "Date d'émission", kind: 'date', width: 16, value: (r) => r.issue_date },
  { header: 'Échéance', kind: 'date', value: (r) => r.due_date },
  { header: "Valable jusqu'au", kind: 'date', width: 16, value: (r) => r.valid_until },
  { header: 'Devise', kind: 'text', width: 9, value: (r) => r.currency },
  { header: 'Total HT', kind: 'money', value: (r) => r.total_ht },
  { header: 'TVA', kind: 'money', value: (r) => r.total_vat },
  { header: 'Total TTC', kind: 'money', value: (r) => r.total_ttc },
  { header: 'Déjà réglé', kind: 'money', value: (r) => r.amount_paid },
  { header: 'Avoirs', kind: 'money', value: (r) => r.credited_total },
  { header: 'Reste à payer', kind: 'money', value: (r) => r.balance_due },
  { header: 'En retard', kind: 'bool', width: 11, value: (r) => r.is_overdue },
  { header: 'Envoyé le', kind: 'datetime', value: (r) => r.sent_at },
  { header: 'Payé le', kind: 'date', value: (r) => r.paid_at },
  { header: 'Moyen de paiement', kind: 'text', width: 18, value: (r) => label(LABELS.paymentMethod, r.payment_method) },
];

export const EXPENSE_COLUMNS: ExportColumn<ExpenseRow>[] = [
  { header: 'Titre', kind: 'text', width: 34, value: (r) => r.title },
  { header: 'Fournisseur', kind: 'text', width: 26, value: (r) => r.supplier_name },
  { header: 'Catégorie', kind: 'text', width: 22, value: (r) => r.category?.name },
  { header: 'Projet', kind: 'text', width: 26, value: (r) => r.project?.title },
  { header: 'Personne', kind: 'text', width: 22, value: (r) => r.user?.name },
  { header: 'Montant HT', kind: 'money', value: (r) => r.amount_ht },
  { header: 'TVA', kind: 'money', value: (r) => r.vat_amount },
  { header: 'Montant TTC', kind: 'money', value: (r) => r.amount_ttc },
  { header: 'Statut', kind: 'text', value: (r) => label(LABELS.expenseStatus, r.status) },
  { header: 'À valider', kind: 'bool', width: 11, value: (r) => r.awaiting_validation },
  { header: 'Date', kind: 'date', value: (r) => r.expense_date },
  { header: 'Échéance', kind: 'date', value: (r) => r.due_date },
  { header: 'En retard', kind: 'bool', width: 11, value: (r) => r.is_overdue },
  { header: 'Payée le', kind: 'date', value: (r) => r.paid_at },
  { header: 'Moyen de paiement', kind: 'text', width: 18, value: (r) => label(LABELS.paymentMethod, r.payment_method) },
  { header: 'Récurrente', kind: 'bool', width: 12, value: (r) => r.is_recurring },
  { header: 'Périodicité', kind: 'text', value: (r) => label(LABELS.recurrence, r.recurrence) },
  { header: 'Justificatif', kind: 'bool', width: 12, value: (r) => r.has_receipt },
];

export const SALARY_COLUMNS: ExportColumn<SalaryRow>[] = [
  { header: 'Employé', kind: 'text', width: 28, value: (r) => r.employee?.name },
  { header: 'Matricule', kind: 'text', value: (r) => r.employee?.matricule },
  { header: 'Poste', kind: 'text', width: 24, value: (r) => r.employee?.job_title },
  { header: 'Mois', kind: 'text', width: 10, value: (r) => r.month },
  { header: 'Statut', kind: 'text', value: (r) => label(LABELS.salaryStatus, r.status) },
  { header: 'Salaire de base', kind: 'money', width: 16, value: (r) => r.base_salary },
  { header: 'Brut', kind: 'money', value: (r) => r.gross_salary },
  { header: 'Retenues', kind: 'money', value: (r) => r.total_deductions },
  { header: 'Net', kind: 'money', value: (r) => r.net_salary },
  { header: 'Personnes à charge', kind: 'integer', width: 19, value: (r) => r.dependents_count },
  { header: 'Date de paiement', kind: 'date', width: 17, value: (r) => r.payment_date },
  { header: 'Moyen de paiement', kind: 'text', width: 18, value: (r) => label(LABELS.paymentMethod, r.payment_method) },
  { header: 'Notes', kind: 'text', width: 30, value: (r) => r.notes },
];