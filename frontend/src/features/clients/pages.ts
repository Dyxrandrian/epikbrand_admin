/**
 * Pages du module, chargées à la demande par le routeur (R35) : second point d'entrée public,
 * à n'importer que via `lazyRouteComponent(() => import('@/features/clients/pages'), …)`.
 */
export { ClientsPage } from './clients-page';
export { ClientPage } from './client-page';
export { ClientFormDialog } from './client-form-dialog';
export { InteractionDialog } from './interaction-dialog';
