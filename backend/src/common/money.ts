/**
 * Calculs d'argent en centimes entiers (BigInt) : aucune erreur de virgule flottante dans les
 * totaux. Seul point d'entrée pour convertir les montants : factures, dépenses, paie, imports.
 *
 * Règle d'arrondi unique : à la moitié, en s'éloignant de zéro (12,345 → 12,35 ; -12,345 → -12,35).
 */

/**
 * Multiplie par 10^digits puis arrondit, sur l'écriture décimale du nombre et non sur sa valeur
 * binaire : 1,005 × 100 donne 100,49999… en flottant, mais 100,5 ici, donc 101 centimes.
 */
function scaleRound(value: number, digits: number): bigint {
  if (!Number.isFinite(value))
    throw new RangeError(`Montant invalide : ${value}.`);
  const [mantissa, exponent = '0'] = String(Math.abs(value)).split('e');
  const rounded = Math.round(
    Number(`${mantissa}e${Number(exponent) + digits}`),
  );
  return BigInt(value < 0 ? -rounded : rounded);
}

/** 12.345 → 1235n. */
export const toCents = (value: number): bigint => scaleRound(value, 2);

/** 1235n → 12.35. Exact jusqu'à 90 000 milliards : bien au-delà de numeric(14,2). */
export const fromCents = (cents: bigint): number => Number(cents) / 100;

/** Taux en fraction → points de base : 0.2 → 2000n, 0.055 → 550n. */
export const toBasisPoints = (rate: number): bigint => scaleRound(rate, 4);

/** Division entière arrondie à la moitié, en s'éloignant de zéro (diviseur positif). */
export function divRound(numerator: bigint, divisor: bigint): bigint {
  if (divisor <= 0n) throw new RangeError('Le diviseur doit être positif.');
  const half = divisor / 2n;
  return numerator >= 0n
    ? (numerator + half) / divisor
    : -((-numerator + half) / divisor);
}

/** Montant × taux, arrondi au centime : 1000n × 0.2 → 200n. */
export const applyRate = (cents: bigint, rate: number): bigint =>
  divRound(cents * toBasisPoints(rate), 10_000n);

/** Deux montants égaux au centime près. */
export const sameAmount = (a: number, b: number): boolean =>
  toCents(a) === toCents(b);

/** Montant arrondi au centime, en nombre : 1.005 → 1.01. */
export const roundToCents = (value: number): number =>
  fromCents(toCents(value));
