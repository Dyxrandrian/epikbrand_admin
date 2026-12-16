import { readEnum } from '@/components/data/list-search';

/**
 * R13 : seul l'onglet passe dans l'URL. Mois, personne, statut et recherche restent dans l'état
 * de l'écran : aucune donnée de paie dans l'adresse ni dans l'historique du navigateur.
 */
export const PAYROLL_TABS = ['salaries', 'summary', 'compensations', 'rules'] as const;
export type PayrollTab = (typeof PAYROLL_TABS)[number];

export interface PayrollSearch {
  tab?: PayrollTab;
}

export function validatePayrollSearch(search: Record<string, unknown>): PayrollSearch {
  return { tab: readEnum(search.tab, PAYROLL_TABS) };
}
