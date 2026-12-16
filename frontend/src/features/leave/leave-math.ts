/**
 * Décompte d'une demande de congé, miroir de `leave-calendar.ts` côté serveur (qui reste juge) :
 * jours ouvrés du lundi au vendredi, demi-journées en début et en fin de période, par année civile.
 */

const DAY_MS = 86_400_000;
const DATE = /^\d{4}-\d{2}-\d{2}$/;

const toTime = (iso: string): number => {
  const [year, month, day] = iso.split('-').map(Number);
  return Date.UTC(year ?? 0, (month ?? 1) - 1, day ?? 1);
};
const toIso = (time: number): string => new Date(time).toISOString().slice(0, 10);

export const addDays = (iso: string, days: number): string => toIso(toTime(iso) + days * DAY_MS);
export const weekday = (iso: string): number => new Date(toTime(iso)).getUTCDay();
export const isWorkingDay = (iso: string): boolean => {
  const day = weekday(iso);
  return day >= 1 && day <= 5;
};

export interface LeaveSpan {
  start_date: string;
  end_date: string;
  start_half_day: boolean;
  end_half_day: boolean;
}

export type SpanProblem = 'incomplete' | 'end_before_start' | 'same_day_halves' | 'too_long';

export interface SpanPreview {
  problem: SpanProblem | null;
  /** Jours décomptés (pas de 0,5). */
  days: number;
  /** Jours décomptés par année civile : le solde se juge année par année. */
  byYear: { year: number; days: number }[];
}

export function previewSpan(span: LeaveSpan): SpanPreview {
  const empty = (problem: SpanProblem): SpanPreview => ({ problem, days: 0, byYear: [] });
  if (!DATE.test(span.start_date) || !DATE.test(span.end_date)) return empty('incomplete');
  const count = Math.round((toTime(span.end_date) - toTime(span.start_date)) / DAY_MS) + 1;
  if (count < 1) return empty('end_before_start');
  if (count > 366) return empty('too_long');
  if (count === 1 && span.start_half_day && span.end_half_day) return empty('same_day_halves');

  const halves = new Map<number, number>();
  for (let i = 0; i < count; i++) {
    const date = addDays(span.start_date, i);
    if (!isWorkingDay(date)) continue;
    let value = 2;
    if (i === 0 && span.start_half_day) value -= 1;
    if (i === count - 1 && span.end_half_day) value -= 1;
    if (value <= 0) continue;
    const year = Number(date.slice(0, 4));
    halves.set(year, (halves.get(year) ?? 0) + value);
  }
  const byYear = [...halves.entries()]
    .sort(([a], [b]) => a - b)
    .map(([year, value]) => ({ year, days: value / 2 }));
  return { problem: null, days: byYear.reduce((sum, item) => sum + item.days, 0), byYear };
}

/* ---------- Périodes du calendrier ---------- */

/** Lundi de la semaine qui contient `iso`. */
export const startOfWeek = (iso: string): string => addDays(iso, -((weekday(iso) + 6) % 7));
export const startOfMonth = (iso: string): string => `${iso.slice(0, 7)}-01`;

/** Même jour un mois plus tôt ou plus tard (ramené au 1er pour éviter les 31 absents). */
export function shiftMonth(iso: string, delta: number): string {
  const [year, month] = iso.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 0, (month ?? 1) - 1 + delta, 1));
  return toIso(date.getTime());
}

/** Toutes les dates de `from` à `to` inclus. */
export function eachDay(from: string, to: string): string[] {
  const days: string[] = [];
  for (let date = from; date <= to; date = addDays(date, 1)) days.push(date);
  return days;
}
