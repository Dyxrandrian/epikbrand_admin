import { getCompanyLocale } from './company-locale';

/** Écart (ms) entre l'heure murale du fuseau et UTC à cet instant. */
function zoneOffset(instant: number, timeZone: string): number {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone,
    hourCycle: 'h23',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  }).formatToParts(new Date(instant));
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(
    part('year'),
    part('month') - 1,
    part('day'),
    part('hour'),
    part('minute'),
    part('second'),
  );
  return wall - Math.floor(instant / 1000) * 1000;
}

/**
 * Horodatage ISO d'un jour `AAAA-MM-JJ` dans le fuseau de l'entreprise (R27) : à 00:00 pour un
 * début, à 23:59:59 pour une échéance (une tâche due ce jour n'est en retard qu'à la fin du jour).
 */
export function companyDayToIso(day: string, edge: 'start' | 'end'): string {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  const wall =
    edge === 'start'
      ? Date.UTC(year, month - 1, date, 0, 0, 0)
      : Date.UTC(year, month - 1, date, 23, 59, 59);
  const { timeZone } = getCompanyLocale();
  let instant = wall - zoneOffset(wall, timeZone);
  // Second passage : l'écart peut changer autour d'un changement d'heure.
  const corrected = wall - zoneOffset(instant, timeZone);
  if (corrected !== instant) instant = corrected;
  return new Date(instant).toISOString();
}

/** Décale un jour `AAAA-MM-JJ` d'un nombre de jours (calcul en UTC, sans fuseau). */
export function shiftDay(day: string, days: number): string {
  const [year = 1970, month = 1, date = 1] = day.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** Nombre de jours entre deux jours `AAAA-MM-JJ`. */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}
