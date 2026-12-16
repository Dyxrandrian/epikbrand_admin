import {
  readBoolean,
  readEnum,
  readListSearch,
  readText,
  type ListSearch,
} from '@/components/data/list-search';
import { EXPENSE_STATUSES, type ExpenseStatus } from './expenses-api';

/** Champs triables par l'API (ExpenseRepository.sortableFields). */
export const EXPENSE_SORTABLE = [
  'expense_date',
  'due_date',
  'amount_ttc',
  'title',
  'status',
  'created_at',
] as const;

/**
 * Onglets : toutes les dépenses, notes de frais à valider (admin et manager), modèles récurrents.
 * Un collaborateur ne voit que ses notes de frais : le serveur filtre pour lui.
 */
export const EXPENSE_TABS = ['all', 'to_validate', 'recurring'] as const;
export type ExpenseTab = (typeof EXPENSE_TABS)[number];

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

/** État de la liste des dépenses dans l'URL (R21). */
export interface ExpensesSearch extends ListSearch {
  tab?: ExpenseTab;
  status?: ExpenseStatus;
  category_id?: string;
  project_id?: string;
  user_id?: string;
  date_from?: string;
  date_to?: string;
  overdue?: boolean;
  has_receipt?: boolean;
}

export function validateExpensesSearch(search: Record<string, unknown>): ExpensesSearch {
  return {
    ...readListSearch(search, EXPENSE_SORTABLE),
    tab: readEnum(search.tab, EXPENSE_TABS),
    status: readEnum(search.status, EXPENSE_STATUSES),
    category_id: readId(search.category_id),
    project_id: readId(search.project_id),
    user_id: readId(search.user_id),
    date_from: readDate(search.date_from),
    date_to: readDate(search.date_to),
    overdue: readBoolean(search.overdue),
    has_receipt: readBoolean(search.has_receipt),
  };
}

/** Nouvelle dépense : projet prérempli (depuis sa fiche). */
export interface NewExpenseSearch {
  project_id?: string;
}

export function validateNewExpenseSearch(search: Record<string, unknown>): NewExpenseSearch {
  return { project_id: readId(search.project_id) };
}
