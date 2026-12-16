import { readEnum } from '@/components/data/list-search';

/** Fenêtres proposées pour les séries (le serveur accepte 1 à 36 mois). */
export const WINDOW_CHOICES = [6, 12, 24] as const;
const WINDOW_VALUES = WINDOW_CHOICES.map(String) as unknown as readonly ['6', '12', '24'];
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** Période dans l'URL (R21) : aucun montant, seulement le mois et la fenêtre. */
export interface DashboardSearch {
  month?: string;
  months?: number;
}

export function validateDashboardSearch(search: Record<string, unknown>): DashboardSearch {
  const month =
    typeof search.month === 'string' && MONTH.test(search.month) ? search.month : undefined;
  const raw = search.months;
  const months = readEnum(
    typeof raw === 'number' || typeof raw === 'string' ? String(raw) : '',
    WINDOW_VALUES,
  );
  return { month, months: months ? Number(months) : undefined };
}
