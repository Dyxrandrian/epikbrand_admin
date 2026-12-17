import { toCents } from '../../common/money.js';
import { oneLine } from './import-values.js';

export const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const PHONE = /^[0-9+()\-.\s]{5,30}$/;
export const MAX_MONEY = 9_999_999_999.99;

/** Texte obligatoire d'une seule ligne : trop long ou absent = erreur. */
export function required(
  value: string,
  label: string,
  max: number,
  errors: string[],
): string | null {
  const text = oneLine(value);
  if (!text) {
    errors.push(`${label} est obligatoire.`);
    return null;
  }
  if (text.length > max) {
    errors.push(`${label} est trop long (${max} caractères au plus).`);
    return null;
  }
  return text;
}

/** Texte facultatif : trop long = tronqué avec un avertissement. */
export function optional(
  value: string,
  label: string,
  max: number,
  warnings: string[],
): string | null {
  const text = oneLine(value);
  if (!text) return null;
  if (text.length > max) {
    warnings.push(`${label} tronqué à ${max} caractères.`);
    return text.slice(0, max);
  }
  return text;
}

export function optionalEmail(
  value: string,
  max: number,
  warnings: string[],
): string | null {
  const text = oneLine(value).toLowerCase();
  if (!text) return null;
  if (!EMAIL.test(text) || text.length > max) {
    warnings.push(
      `Adresse e-mail invalide (« ${text.slice(0, 40)} ») : ignorée.`,
    );
    return null;
  }
  return text;
}

export function optionalPhone(
  value: string,
  warnings: string[],
): string | null {
  const text = oneLine(value);
  if (!text) return null;
  if (!PHONE.test(text)) {
    warnings.push(`Téléphone invalide (« ${text.slice(0, 40)} ») : ignoré.`);
    return null;
  }
  return text;
}

export const shortLabel = (text: string, max = 80): string =>
  text.length > max ? `${text.slice(0, max - 1)}…` : text;

export const cents = (value: number): number => Number(toCents(value));
