/**
 * Pages du module, chargées à la demande par le routeur (R35) : second point d'entrée public,
 * à n'importer que via `lazyRouteComponent(() => import('@/features/expenses/pages'), …)`.
 */
export { ExpensesPage } from './expenses-page';
export { ExpensePage } from './expense-page';
export { ExpenseCreatePage } from './expense-form-page';
export { ExpenseEditPage } from './expense-form-page';
