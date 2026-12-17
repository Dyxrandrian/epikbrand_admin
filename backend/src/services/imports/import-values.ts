import { roundToCents } from '../../common/money.js';
import { localClock } from '../../jobs/job-time.js';

/** Minuscules, sans accents ni emojis, séparateurs ramenés à un seul espace. */
export const normalize = (text: string): string =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

/** Texte nettoyé : caractères de contrôle retirés, espaces insécables ordinaires, bords rognés. */
export const clean = (value: string | null | undefined): string =>
  (value ?? '')
    // oxlint-disable-next-line no-control-regex -- filtrer les caractères de contrôle est le but
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, '')
    .replace(/[\u202f\u00a0]/g, ' ')
    .trim();

/** Comme clean, sur une seule ligne. */
export const oneLine = (value: string | null | undefined): string =>
  clean(value).replace(/\s+/g, ' ');

/** Liste simple : séparée par saut de ligne, point-virgule ou virgule. */
export const splitList = (value: string | null | undefined): string[] =>
  clean(value)
    .split(/[\n;,]+/)
    .map((part) => part.trim())
    .filter(Boolean);

/**
 * Relation Notion : « nom (https://notion.so/…), nom (…) ». Les noms peuvent contenir des virgules :
 * on coupe sur les adresses, pas sur les virgules. Sans adresse, c'est une liste simple.
 */
export function parseRelations(value: string | null | undefined): string[] {
  const text = clean(value);
  if (!text) return [];
  if (!/\(https?:\/\//i.test(text)) return splitList(text);
  return text
    .split(/\s*\(https?:\/\/[^)]*\)\s*(?:,\s*)?/)
    .map((part) => part.trim())
    .filter(Boolean);
}

// ---------- Dates ----------

const MONTHS: Record<string, number> = {
  janvier: 1,
  janv: 1,
  jan: 1,
  january: 1,
  fevrier: 2,
  fev: 2,
  feb: 2,
  february: 2,
  mars: 3,
  mar: 3,
  march: 3,
  avril: 4,
  avr: 4,
  apr: 4,
  april: 4,
  mai: 5,
  may: 5,
  juin: 6,
  jun: 6,
  june: 6,
  juillet: 7,
  juil: 7,
  jul: 7,
  july: 7,
  aout: 8,
  aug: 8,
  august: 8,
  septembre: 9,
  sept: 9,
  sep: 9,
  september: 9,
  octobre: 10,
  oct: 10,
  october: 10,
  novembre: 11,
  nov: 11,
  november: 11,
  decembre: 12,
  dec: 12,
  december: 12,
};

const pad = (n: number): string => String(n).padStart(2, '0');

function validDay(year: number, month: number, day: number): string | null {
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  )
    return null;
  if (year < 2000 || year > 2100) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
}

/**
 * AAAA-MM-JJ, JJ/MM/AAAA, « 16 septembre 2024 » (heure facultative), « September 16, 2024 ».
 * Une plage Notion (« début → fin ») donne sa date de début. Renvoie null si illisible.
 */
export function parseDate(raw: string | null | undefined): string | null {
  const text = clean(raw).split(/\s*(?:→|->|—|–)\s*/)[0];
  if (!text) return null;

  let match = /^(\d{4})-(\d{2})-(\d{2})(?:[T\s].*)?$/.exec(text);
  if (match) return validDay(+match[1], +match[2], +match[3]);

  match = /^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})(?:\s.*)?$/.exec(text);
  if (match) return validDay(+match[3], +match[2], +match[1]);

  const words = normalize(text);
  match = /^(\d{1,2})(?:er)? ([a-z]+) (\d{4})(?: .*)?$/.exec(words);
  if (match && MONTHS[match[2]])
    return validDay(+match[3], MONTHS[match[2]], +match[1]);

  match = /^([a-z]+) (\d{1,2}) (\d{4})(?: .*)?$/.exec(words);
  if (match && MONTHS[match[1]])
    return validDay(+match[3], MONTHS[match[1]], +match[2]);
  return null;
}

/** Instant correspondant à « jour + heure » dans le fuseau donné (gère l'heure d'été). */
export function atLocalTime(day: string, time: string, timeZone: string): Date {
  const [year, month, dayOfMonth] = day.split('-').map(Number);
  const [hours, minutes] = time.split(':').map(Number);
  const target = Date.UTC(year, month - 1, dayOfMonth, hours, minutes);

  let instant = target;
  for (let pass = 0; pass < 2; pass++) {
    const clock = localClock(timeZone, new Date(instant));
    instant -= Date.parse(`${clock.date}T${clock.time}:00Z`) - target;
  }
  return new Date(instant);
}

// ---------- Montants ----------

/**
 * « 200 000,00 € », « 1 234.50 », « 1.234,5 », « 12 500 Ar » : le dernier séparateur suivi de
 * 1 ou 2 chiffres est la virgule décimale ; le symbole de devise est ignoré.
 */
export function parseAmount(raw: string | null | undefined): number | null {
  const text = clean(raw)
    .replace(/\s+/g, '')
    .replace(/(?:MGA|EUR|USD|Ariary|Ar|€|\$)/gi, '');
  if (!/^-?[\d.,]+$/.test(text) || !/\d/.test(text)) return null;

  const negative = text.startsWith('-');
  const body = negative ? text.slice(1) : text;
  const lastComma = body.lastIndexOf(',');
  const lastDot = body.lastIndexOf('.');

  let index = -1;
  if (lastComma >= 0 && lastDot >= 0) index = Math.max(lastComma, lastDot);
  else if (lastComma >= 0)
    index =
      body.indexOf(',') === lastComma && /,\d{1,2}$/.test(body)
        ? lastComma
        : -1;
  else if (lastDot >= 0)
    index =
      body.indexOf('.') === lastDot && /\.\d{1,2}$/.test(body) ? lastDot : -1;

  const value =
    index >= 0
      ? Number(
          `${body.slice(0, index).replace(/[.,]/g, '')}.${body.slice(index + 1)}`,
        )
      : Number(body.replace(/[.,]/g, ''));
  if (!Number.isFinite(value)) return null;
  // Arrondi au centime sur l'écriture décimale : « 1,005 » donne 1,01 (et non 1,00 en flottant).
  return roundToCents(negative ? -value : value);
}

/**
 * Taux en fraction : « 20 % », « 20% », « 20 », « 5,5 % » → 0.2, 0.055 ; « 0,2 » ou « 0.055 » sont
 * déjà des fractions. Sans « % », une valeur au-delà de 1 est un pourcentage. Null si illisible ou
 * hors de 0 à 100 %. Pas de parseAmount ici : il arrondit au centime et prend « 0,055 » pour 55.
 */
export function parseRate(raw: string | null | undefined): number | null {
  const text = clean(raw).replace(/\s+/g, '');
  const percent = text.endsWith('%');
  const body = (percent ? text.slice(0, -1) : text).replace(',', '.');
  if (!/^\d+(?:\.\d+)?$/.test(body)) return null;
  const value = Number(body);
  const rate = percent || value > 1 ? value / 100 : value;
  if (rate > 1) return null;
  return Math.round(rate * 1_000_000) / 1_000_000;
}
