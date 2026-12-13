import { addDays } from '../hr/leave-calendar.js';
import { addMonths } from '../payroll/payroll-calendar.js';
import { weekRange } from '../projects/project-dates.js';

export const REPORT_FREQUENCIES = ['weekly', 'monthly'] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

/** Un rapport en retard est encore envoyé dans ce délai (jours) ; au-delà, la période est sautée. */
const CATCH_UP_DAYS = 3;

const dayOfMonth = (today: string): number => Number(today.slice(8, 10));

/** Identifiant de la période en cours : lundi de la semaine, ou mois. */
export function periodKey(frequency: ReportFrequency, today: string): string {
  return frequency === 'weekly' ? weekRange(today).from : today.slice(0, 7);
}

/** Vrai du lundi au mercredi (hebdomadaire) ou du 1er au 3 du mois (mensuel). */
export function isDueToday(frequency: ReportFrequency, today: string): boolean {
  return frequency === 'weekly'
    ? today <= addDays(weekRange(today).from, CATCH_UP_DAYS - 1)
    : dayOfMonth(today) <= CATCH_UP_DAYS;
}

/** Mois couvert par le rapport, et s'il est clos (complet) ou en cours (cumul à ce jour). */
export function reportMonth(
  frequency: ReportFrequency,
  today: string,
): { month: string; closed: boolean } {
  const current = today.slice(0, 7);
  const closed = frequency === 'monthly' || dayOfMonth(today) <= CATCH_UP_DAYS;
  return { month: closed ? addMonths(current, -1) : current, closed };
}