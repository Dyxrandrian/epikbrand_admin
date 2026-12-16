import { getCompanyLocale } from './company-locale';

/** Affiché quand une valeur est absente (un champ peut manquer selon le rôle, R18). */
export const EMPTY_VALUE = '—';

/** Devises affichées sans décimales (R26 : l'Ariary). */
const ZERO_DECIMAL_CURRENCIES: ReadonlySet<string> = new Set(['MGA']);

/** Nombre de décimales affichées et saisies pour une devise. */
export function currencyDecimals(currency: string): number {
  return ZERO_DECIMAL_CURRENCIES.has(currency) ? 0 : 2;
}

const DATE_ONLY = /^(\d{4})-(\d{2})-(\d{2})$/;

type Amount = number | string | null | undefined;
type DateStyle = 'short' | 'medium' | 'long' | 'full';

/* Les formateurs Intl coûtent cher à créer : on les garde, la clé inclut langue, devise et fuseau. */
const numberFormats = new Map<string, Intl.NumberFormat>();
const dateFormats = new Map<string, Intl.DateTimeFormat>();

function numberFormat(options: Intl.NumberFormatOptions): Intl.NumberFormat {
  const { locale } = getCompanyLocale();
  const key = JSON.stringify([locale, options]);
  let format = numberFormats.get(key);
  if (!format) {
    format = new Intl.NumberFormat(locale, options);
    numberFormats.set(key, format);
  }
  return format;
}

function dateFormat(options: Intl.DateTimeFormatOptions): Intl.DateTimeFormat {
  const { locale } = getCompanyLocale();
  const key = JSON.stringify([locale, options]);
  let format = dateFormats.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, options);
    dateFormats.set(key, format);
  }
  return format;
}

function toNumber(value: Amount): number | null {
  if (value === null || value === undefined || value === '') return null;
  const number = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(number) ? number : null;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (value === null || value === undefined || value === '') return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Montant dans la devise de l'entreprise (ou celle du document). Les montants de l'API sont décimaux. */
export function formatMoney(
  amount: Amount,
  currency: string = getCompanyLocale().currency,
): string {
  const number = toNumber(amount);
  if (number === null) return EMPTY_VALUE;
  // L'Ariary s'affiche sans décimales, sauf un montant calculé qui garde des centimes (TVA, remise) :
  // l'arrondir afficherait « 0 Ar » de reste à payer sur une facture non soldée.
  const digits =
    ZERO_DECIMAL_CURRENCIES.has(currency) && Number.isInteger(Math.round(number * 100) / 100)
      ? 0
      : ZERO_DECIMAL_CURRENCIES.has(currency)
        ? 2
        : undefined;
  return numberFormat({
    style: 'currency',
    currency,
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(number);
}

/**
 * Montant court pour les tuiles de chiffres (« 59,4 M Ar ») : la largeur ne dépend plus du nombre
 * de chiffres. Sous le million, le montant exact reste lisible et s'affiche tel quel.
 */
export function formatMoneyShort(
  amount: Amount,
  currency: string = getCompanyLocale().currency,
): string {
  const number = toNumber(amount);
  if (number === null) return EMPTY_VALUE;
  if (Math.abs(number) < 1_000_000) return formatMoney(number, currency);
  return numberFormat({
    style: 'currency',
    currency,
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(number);
}

export function formatNumber(value: Amount, options: Intl.NumberFormatOptions = {}): string {
  const number = toNumber(value);
  return number === null ? EMPTY_VALUE : numberFormat(options).format(number);
}

const BYTE_UNITS = ['byte', 'kilobyte', 'megabyte', 'gigabyte', 'terabyte'] as const;

/** Taille de fichier lisible (« 1,5 Go »), en unités de 1024. */
export function formatBytes(bytes: Amount): string {
  const number = toNumber(bytes);
  if (number === null) return EMPTY_VALUE;
  let value = Math.max(0, number);
  let unit = 0;
  while (value >= 1024 && unit < BYTE_UNITS.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return numberFormat({
    style: 'unit',
    unit: BYTE_UNITS[unit],
    unitDisplay: 'short',
    maximumFractionDigits: unit === 0 ? 0 : 1,
  }).format(value);
}

/** Taux exprimé entre 0 et 1 (ex. TVA 0.2 → « 20 % »). */
export function formatPercent(rate: Amount, maximumFractionDigits = 2): string {
  const number = toNumber(rate);
  return number === null
    ? EMPTY_VALUE
    : numberFormat({ style: 'percent', maximumFractionDigits }).format(number);
}

/**
 * Date calendaire. Une date `AAAA-MM-JJ` s'affiche telle quelle, sans décalage de fuseau (R27) ;
 * un horodatage est ramené au jour dans le fuseau de l'entreprise.
 */
export function formatDate(
  value: string | Date | null | undefined,
  style: DateStyle = 'medium',
): string {
  if (typeof value === 'string') {
    const match = DATE_ONLY.exec(value);
    if (match) {
      const [, year, month, day] = match;
      const utc = new Date(Date.UTC(Number(year), Number(month) - 1, Number(day)));
      return dateFormat({ dateStyle: style, timeZone: 'UTC' }).format(utc);
    }
  }
  const date = toDate(value);
  return date
    ? dateFormat({ dateStyle: style, timeZone: getCompanyLocale().timeZone }).format(date)
    : EMPTY_VALUE;
}

/** Horodatage ISO 8601 affiché dans le fuseau de l'entreprise (R27). */
export function formatDateTime(
  value: string | Date | null | undefined,
  options: { dateStyle?: DateStyle; timeStyle?: DateStyle } = {},
): string {
  const date = toDate(value);
  if (!date) return EMPTY_VALUE;
  const { dateStyle = 'medium', timeStyle = 'short' } = options;
  return dateFormat({ dateStyle, timeStyle, timeZone: getCompanyLocale().timeZone }).format(date);
}

export function formatTime(value: string | Date | null | undefined): string {
  const date = toDate(value);
  return date
    ? dateFormat({ timeStyle: 'short', timeZone: getCompanyLocale().timeZone }).format(date)
    : EMPTY_VALUE;
}

const RELATIVE_STEPS: readonly [Intl.RelativeTimeFormatUnit, number][] = [
  ['second', 60],
  ['minute', 60],
  ['hour', 24],
  ['day', 7],
  ['week', 4.345],
  ['month', 12],
  ['year', Number.POSITIVE_INFINITY],
];

/** « il y a 5 minutes », « dans 2 jours ». */
export function formatRelative(
  value: string | Date | null | undefined,
  now: Date = new Date(),
): string {
  const date = toDate(value);
  if (!date) return EMPTY_VALUE;
  let delta = (date.getTime() - now.getTime()) / 1000;
  const format = new Intl.RelativeTimeFormat(getCompanyLocale().locale, { numeric: 'auto' });
  for (const [unit, size] of RELATIVE_STEPS) {
    if (Math.abs(delta) < size) return format.format(Math.round(delta), unit);
    delta /= size;
  }
  return format.format(Math.round(delta), 'year');
}

/** Jour `AAAA-MM-JJ` d'un instant dans le fuseau de l'entreprise (par défaut : aujourd'hui). */
export function toCompanyIsoDate(value: Date = new Date()): string {
  const parts = dateFormat({
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    timeZone: getCompanyLocale().timeZone,
    numberingSystem: 'latn',
  }).formatToParts(value);
  const part = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? '';
  return `${part('year')}-${part('month')}-${part('day')}`;
}
