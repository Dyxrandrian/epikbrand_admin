/**
 * Calculs d'aperçu de la paie, miroir de `payroll-engine.ts` côté serveur (qui reste juge) :
 * centimes et points de base entiers, arrondi « moitié vers le haut » une seule fois.
 */

/** « 1 250 000,5 » → 125000050 centimes ; null si illisible. */
export function parseCents(value: string): number | null {
  const text = value.replace(/[\s  ]/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const [whole = '0', fraction = ''] = text.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}

/** Montant saisi → nombre pour l'API ; null si vide ou illisible. */
export function toAmount(value: string): number | null {
  const cents = value.trim() ? parseCents(value) : null;
  return cents === null ? null : cents / 100;
}

/** Taux saisi en pourcentage (« 20 », « 0,5 ») → points de base (2000, 50) ; null si invalide. */
export function parsePercentBasisPoints(value: string): number | null {
  const text = value.replace(/\s/g, '').replace(',', '.');
  if (!/^\d+(\.\d{0,2})?$/.test(text)) return null;
  const bp = Math.round(Number(text) * 100);
  return bp <= 10_000 ? bp : null;
}

/** Pourcentage saisi → fraction pour l'API (« 20 » → 0.2). */
export const percentToRate = (value: string): number | null => {
  const bp = parsePercentBasisPoints(value);
  return bp === null ? null : bp / 10_000;
};

/** Fraction de l'API → pourcentage à éditer (0.2 → « 20 »). */
export const rateToPercent = (rate: number | null | undefined): string =>
  rate === null || rate === undefined ? '' : String(Math.round(rate * 1_000_000) / 10_000);

/** Montant de l'API → texte à éditer. */
export const amountToText = (amount: number | null | undefined): string =>
  amount === null || amount === undefined ? '' : String(amount);

export interface BracketInput {
  /** Plafond en centimes ; null = sans limite (dernière tranche). */
  upToCents: number | null;
  basisPoints: number;
}

export interface BracketShare {
  fromCents: number;
  toCents: number | null;
  basisPoints: number;
  /** Part de la base dans la tranche, et ce qu'elle produit (non arrondi, en centimes × pb). */
  taxedCents: number;
  amountCents: number;
}

const divRound = (n: number, d: number) => Math.floor((n + Math.floor(d / 2)) / d);

/**
 * Barème progressif appliqué à une base : détail par tranche et total, après plafond, arrondi
 * de la base, réduction par personne à charge et minimum de perception.
 */
export function previewProgressive(input: {
  baseCents: number;
  brackets: readonly BracketInput[];
  baseCapCents: number | null;
  roundingStepCents: number | null;
  familyReductionCents: number;
  dependents: number;
  minimumCents: number | null;
}): {
  baseCents: number;
  shares: BracketShare[];
  grossCents: number;
  reductionCents: number;
  totalCents: number;
} {
  let base = Math.max(0, input.baseCents);
  if (input.baseCapCents !== null && base > input.baseCapCents) base = input.baseCapCents;
  if (input.roundingStepCents && input.roundingStepCents > 0)
    base -= base % input.roundingStepCents;

  const shares: BracketShare[] = [];
  let raw = 0;
  let lower = 0;
  for (const bracket of input.brackets) {
    const upper = bracket.upToCents;
    const top = upper === null || base < upper ? base : upper;
    const taxed = Math.max(0, top - lower);
    raw += taxed * bracket.basisPoints;
    shares.push({
      fromCents: lower,
      toCents: upper,
      basisPoints: bracket.basisPoints,
      taxedCents: taxed,
      amountCents: divRound(taxed * bracket.basisPoints, 10_000),
    });
    if (upper === null || base <= upper) break;
    lower = upper;
  }
  if (base <= 0) {
    return { baseCents: 0, shares, grossCents: 0, reductionCents: 0, totalCents: 0 };
  }
  const gross = divRound(raw, 10_000);
  const reduction = input.familyReductionCents * Math.max(0, input.dependents);
  let total = gross > reduction ? gross - reduction : 0;
  if (input.minimumCents !== null && total < input.minimumCents) total = input.minimumCents;
  return {
    baseCents: base,
    shares,
    grossCents: gross,
    reductionCents: Math.min(reduction, gross),
    totalCents: total,
  };
}

/** Mois courant et voisins, au format `AAAA-MM`. */
export function shiftMonth(month: string, delta: number): string {
  const [year, m] = month.split('-').map(Number);
  const date = new Date(Date.UTC(year ?? 2000, (m ?? 1) - 1 + delta, 1));
  return date.toISOString().slice(0, 7);
}
