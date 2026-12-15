/**
 * Calculs d'aperçu en centimes entiers (R26) : on évite les erreurs de virgule flottante,
 * mais le total officiel affiché vient toujours de la réponse du serveur.
 */

const DECIMAL = /^(-)?(\d+)(?:[.,](\d*))?$/;

/** « 12.345 » → 1235 ; arrondi au centime le plus proche (moitié vers l'extérieur). `null` si illisible. */
export function toCents(amount: number | string): number | null {
  const text =
    typeof amount === 'number' ? (Number.isFinite(amount) ? amount.toFixed(3) : '') : amount.trim();
  const match = DECIMAL.exec(text.replace(/\s/g, ''));
  if (!match) return null;
  const [, sign, whole = '0', fraction = ''] = match;
  const padded = fraction.padEnd(3, '0');
  let cents = Number(whole) * 100 + Number(padded.slice(0, 2));
  if (Number(padded[2]) >= 5) cents += 1;
  return sign ? -cents : cents;
}

export function fromCents(cents: number): number {
  return cents / 100;
}

/** Applique un taux (TVA, remise) à un montant en centimes, arrondi au centime. */
export function applyRate(cents: number, rate: number): number {
  return Math.round(cents * rate);
}

export function sumCents(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}
