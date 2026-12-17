/**
 * Pages du module, chargées à la demande par le routeur (R35) : second point d'entrée public,
 * à n'importer que via `lazyRouteComponent(() => import('@/features/leave/pages'), …)`.
 */
export { LeavePage } from './leave-page';
export { LeaveRequestPage } from './leave-request-page';
export { LeaveRequestDialog } from './leave-request-dialog';
