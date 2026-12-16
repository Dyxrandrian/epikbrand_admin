import { toCents } from '@/lib/money';

/**
 * Aperçu des montants d'une dépense, calculé comme le serveur (expense-amounts.ts) : centimes
 * entiers, arrondi à la moitié supérieure. Ce n'est qu'un aperçu (R26) : le serveur reste juge
 * et renvoie AMOUNT_MISMATCH si HT, TVA et TTC ne concordent pas.
 */

/** Saisie de la TVA : un taux, un montant, ou le TTC payé (la TVA en est déduite). */
export type VatMode = 'rate' | 'amount' | 'ttc';
export const VAT_MODES: readonly VatMode[] = ['rate', 'amount', 'ttc'];

export interface ExpenseLineDraft {
  quantity: string;
  unit_price: string;
}

const positiveCents = (value: string): bigint | null => {
  if (!value.trim()) return null;
  const cents = toCents(value);
  return cents === null || cents < 0 ? null : BigInt(cents);
};

/** Division arrondie à la moitié supérieure (valeurs positives). */
const divRound = (n: bigint, d: bigint): bigint => (n + d / 2n) / d;

/** Total d'une ligne en centimes : quantité × prix unitaire, arrondi au centime. */
export function lineCents(line: ExpenseLineDraft): bigint | null {
  const quantity = positiveCents(line.quantity);
  const price = positiveCents(line.unit_price);
  if (quantity === null || price === null) return null;
  return divRound(quantity * price, 100n);
}

export interface ExpensePreview {
  /** Centimes ; null quand la saisie ne permet pas encore de calculer. */
  lines: (number | null)[];
  ht: number | null;
  vat: number | null;
  ttc: number | null;
  /** TTC saisi inférieur au HT. */
  ttcBelowHt: boolean;
}

export function previewExpense(input: {
  useLines: boolean;
  lines: readonly ExpenseLineDraft[];
  amountHt: string;
  vatMode: VatMode;
  vatValue: string;
}): ExpensePreview {
  const lines = input.lines.map(lineCents);
  let ht: bigint | null;
  if (input.useLines) {
    ht =
      lines.some((cents) => cents === null) || lines.length === 0
        ? null
        : lines.reduce<bigint>((sum, cents) => sum + (cents ?? 0n), 0n);
  } else {
    ht = positiveCents(input.amountHt);
  }
  const result = (vat: bigint | null, ttcBelowHt = false): ExpensePreview => ({
    lines: lines.map((cents) => (cents === null ? null : Number(cents))),
    ht: ht === null ? null : Number(ht),
    vat: vat === null ? null : Number(vat),
    ttc: ht === null || vat === null ? null : Number(ht + vat),
    ttcBelowHt,
  });
  if (ht === null) return result(null);

  const value = input.vatValue.trim();
  if (value === '') return result(0n); // rien de saisi : TVA nulle, comme le serveur
  if (input.vatMode === 'rate') {
    const points = positiveCents(value); // « 20 » → 2000 points de base
    if (points === null || points > 10_000n) return result(null);
    return result(divRound(ht * points, 10_000n));
  }
  if (input.vatMode === 'amount') return result(positiveCents(value));
  const ttc = positiveCents(value);
  if (ttc === null) return result(null);
  return ttc < ht ? result(null, true) : result(ttc - ht);
}

/** Saisie « 12,5 » → 12.5 pour l'API. */
export function toApiAmount(value: string): number {
  const cents = toCents(value);
  return cents === null ? 0 : cents / 100;
}

/** Taux saisi en pourcentage (« 20 ») → fraction pour l'API (0.2). */
export function percentToRate(value: string): number {
  const cents = toCents(value || '0');
  return cents === null ? 0 : cents / 10_000;
}

export function isPercent(value: string): boolean {
  const cents = toCents(value);
  return cents !== null && cents >= 0 && cents <= 10_000;
}

export function isAmount(value: string): boolean {
  const cents = toCents(value);
  return cents !== null && cents >= 0;
}
