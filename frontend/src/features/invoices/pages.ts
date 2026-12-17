/**
 * Pages du module, chargées à la demande par le routeur (R35) : second point d'entrée public,
 * à n'importer que via `lazyRouteComponent(() => import('@/features/invoices/pages'), …)`.
 */
export { InvoicesPage } from './invoices-page';
export { InvoicePage } from './invoice-page';
export { InvoiceCreatePage } from './invoice-editor-page';
export { InvoiceEditPage } from './invoice-editor-page';
