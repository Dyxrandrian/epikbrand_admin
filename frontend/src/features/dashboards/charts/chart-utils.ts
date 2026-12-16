import { useEffect, useRef, useState } from 'react';
import { getCompanyLocale } from '@/lib/company-locale';
import { formatNumber } from '@/lib/format';

/** Couleurs catégorielles dans l'ordre validé : jamais recyclées, toujours dans cet ordre. */
export const SERIES = [
  'var(--series-1)',
  'var(--series-2)',
  'var(--series-3)',
  'var(--series-4)',
  'var(--series-5)',
  'var(--series-6)',
] as const;
/** Série de contexte (ex. année précédente) : gris de mise en retrait. */
export const MUTED_SERIES = 'var(--series-muted)';

/** Largeur d'un élément, suivie au redimensionnement (les SVG se dessinent à la taille réelle). */
export function useElementWidth<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  const [width, setWidth] = useState(0);
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setWidth(Math.floor(entry.contentRect.width));
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);
  return [ref, width] as const;
}

/** Graduations « rondes » couvrant [min, max], zéro toujours inclus. */
export function niceTicks(min: number, max: number, target = 4): number[] {
  const low = Math.min(0, min);
  const high = Math.max(0, max);
  if (low === high) return [0, 1];
  const raw = (high - low) / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * magnitude).find((s) => s >= raw) ?? magnitude * 10;
  const start = Math.floor(low / step) * step;
  const end = Math.ceil(high / step) * step;
  const ticks: number[] = [];
  for (let value = start; value <= end + step / 2; value += step)
    ticks.push(Math.round(value * 1e6) / 1e6);
  return ticks;
}

/** Graduation compacte : en entier sous 10 000, puis « 12 k », « 1,5 M ». */
export function formatTick(value: number): string {
  return Math.abs(value) < 10_000
    ? formatNumber(value, { maximumFractionDigits: 0 })
    : formatNumber(value, { notation: 'compact', maximumFractionDigits: 1 });
}

const monthFormats = new Map<string, Intl.DateTimeFormat>();
function monthFormat(options: Intl.DateTimeFormatOptions) {
  const { locale } = getCompanyLocale();
  const key = JSON.stringify([locale, options]);
  let format = monthFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { ...options, timeZone: 'UTC' });
    monthFormats.set(key, format);
  }
  return format;
}

const toUtc = (value: string) => {
  const [year, month, day] = value.split('-').map(Number);
  return new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1));
};

/** « 2026-03 » → « mars » (ou « mars 26 » quand la série couvre plusieurs années). */
export function monthLabel(month: string, withYear = false): string {
  return monthFormat(withYear ? { month: 'short', year: '2-digit' } : { month: 'short' }).format(
    toUtc(month),
  );
}

/** « 2026-03 » → « mars 2026 ». */
export function monthTitle(month: string): string {
  return monthFormat({ month: 'long', year: 'numeric' }).format(toUtc(month));
}

/** « 2026-12-14 » → « 14 déc. ». */
export function dayLabel(date: string): string {
  return monthFormat({ day: 'numeric', month: 'short' }).format(toUtc(date));
}

/** « 2026-12-14 » → « lun. 14 ». */
export function weekdayLabel(date: string): string {
  return monthFormat({ weekday: 'short', day: 'numeric' }).format(toUtc(date));
}

/** Les mois d'une série couvrent-ils plusieurs années ? */
export const spansYears = (months: readonly string[]) =>
  new Set(months.map((month) => month.slice(0, 4))).size > 1;

/** Pourcentage déjà exprimé de 0 à 100 (format du serveur) → « 42,5 % ». */
export function formatShare(value: number | null | undefined, digits = 1): string {
  if (value === null || value === undefined) return '—';
  return formatNumber(value / 100, { style: 'percent', maximumFractionDigits: digits });
}
