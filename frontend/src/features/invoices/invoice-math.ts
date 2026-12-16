import { toCents } from '@/lib/money';

/**
 * Aperçu des montants d'un document, calculé comme le serveur (InvoiceCalculator) : en centimes
 * entiers (BigInt), remise de ligne puis remise globale répartie au prorata des taux de TVA,
 * arrondi à la moitié supérieure. Ce n'est qu'un aperçu (R26) : les totaux enregistrés sont ceux
 * que renvoie le serveur.
 */

export type DiscountKind = 'none' | 'percent' | 'amount';

export interface LineDraft {
  quantity: string;
  unit_price: string;
  /** Taux en pourcentage (« 20 » = 20 %). */
  vat_percent: string;
  discount_type: DiscountKind;
  discount_value: string;
}

export interface LinePreview {
  /** Centimes ; null si une saisie de la ligne est illisible. */
  gross: number | null;
  discount: number | null;
  total: number | null;
  discountTooHigh: boolean;
}

export interface VatPreview {
  /** Fraction (0.2). */
  rate: number;
  base: number;
  vat: number;
}

export interface DocumentPreview {
  lines: LinePreview[];
  subtotal: number;
  discount: number;
  totalHt: number;
  vat: VatPreview[];
  totalVat: number;
  totalTtc: number;
  /** Une ligne au moins est illisible ou incohérente : les totaux sont partiels. */
  incomplete: boolean;
  globalDiscountTooHigh: boolean;
}

const big = (value: string): bigint | null => {
  if (!value.trim()) return null;
  const cents = toCents(value);
  return cents === null || cents < 0 ? null : BigInt(cents);
};

/** « 20 » → 2000 points de base (0,2 × 10 000). */
export function percentToBasisPoints(value: string): bigint | null {
  const cents = toCents(value);
  return cents === null || cents < 0 || cents > 10_000 ? null : BigInt(cents);
}

const divRound = (n: bigint, d: bigint): bigint => (n + d / 2n) / d;

function allocate(total: bigint, weights: readonly bigint[]): bigint[] {
  const sum = weights.reduce((acc, weight) => acc + weight, 0n);
  if (total === 0n || sum === 0n) return weights.map(() => 0n);
  const shares = weights.map((weight) => (total * weight) / sum);
  let left = total - shares.reduce((acc, share) => acc + share, 0n);
  const order = weights
    .map((weight, index) => ({ index, remainder: (total * weight) % sum }))
    .sort((a, b) =>
      a.remainder === b.remainder ? a.index - b.index : a.remainder > b.remainder ? -1 : 1,
    );
  for (const { index } of order) {
    if (left <= 0n) break;
    shares[index] = (shares[index] ?? 0n) + 1n;
    left -= 1n;
  }
  return shares;
}

function discountOf(kind: DiscountKind, value: string, base: bigint): bigint | null {
  if (kind === 'none' || !value.trim()) return 0n;
  const amount = big(value);
  if (amount === null) return null;
  // Pourcentage saisi « 10 » → 1000 ; montant « 5 » → 500 centimes.
  return kind === 'percent' ? divRound(base * amount, 10_000n) : amount;
}

export function previewDocument(
  lines: readonly LineDraft[],
  globalDiscount: { type: DiscountKind; value: string },
): DocumentPreview {
  let incomplete = false;
  const computed = lines.map((line) => {
    const quantity = big(line.quantity);
    const price = big(line.unit_price);
    const rate = percentToBasisPoints(line.vat_percent || '0');
    if (quantity === null || price === null || rate === null) {
      incomplete = true;
      return null;
    }
    const gross = divRound(quantity * price, 100n);
    const discount = discountOf(line.discount_type, line.discount_value, gross);
    if (discount === null) {
      incomplete = true;
      return null;
    }
    const tooHigh = discount > gross;
    if (tooHigh) incomplete = true;
    return { gross, discount, total: tooHigh ? 0n : gross - discount, rate, tooHigh };
  });

  const valid = computed.filter((line) => line !== null);
  const subtotal = valid.reduce((sum, line) => sum + line.total, 0n);
  const rawDiscount = discountOf(globalDiscount.type, globalDiscount.value, subtotal) ?? 0n;
  const globalDiscountTooHigh = rawDiscount > subtotal;
  const documentDiscount = globalDiscountTooHigh ? 0n : rawDiscount;

  const byRate = new Map<bigint, bigint>();
  for (const line of valid) byRate.set(line.rate, (byRate.get(line.rate) ?? 0n) + line.total);
  const groups = [...byRate.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  const shares = allocate(
    documentDiscount,
    groups.map(([, total]) => total),
  );
  const vat = groups
    .map(([rate, total], index) => {
      const base = total - (shares[index] ?? 0n);
      return { rate, base, vat: divRound(base * rate, 10_000n) };
    })
    .filter((group) => group.base > 0n);

  const totalVat = vat.reduce((sum, group) => sum + group.vat, 0n);
  const totalHt = subtotal - documentDiscount;

  return {
    lines: computed.map((line) =>
      line
        ? {
            gross: Number(line.gross),
            discount: Number(line.discount),
            total: line.tooHigh ? null : Number(line.total),
            discountTooHigh: line.tooHigh,
          }
        : { gross: null, discount: null, total: null, discountTooHigh: false },
    ),
    subtotal: Number(subtotal),
    discount: Number(documentDiscount),
    totalHt: Number(totalHt),
    vat: vat.map((group) => ({
      rate: Number(group.rate) / 10_000,
      base: Number(group.base),
      vat: Number(group.vat),
    })),
    totalVat: Number(totalVat),
    totalTtc: Number(totalHt + totalVat),
    incomplete,
    globalDiscountTooHigh,
  };
}

/** Saisie « 12,5 » → 12.5 pour l'API (montant décimal au centime). */
export function toApiNumber(value: string): number {
  const cents = toCents(value);
  return cents === null ? 0 : cents / 100;
}

/** Taux saisi en pourcentage (« 20 ») → fraction pour l'API (0.2). */
export function percentToRate(value: string): number {
  const points = percentToBasisPoints(value || '0');
  return points === null ? 0 : Number(points) / 10_000;
}

/** Fraction de l'API (0.2) → saisie en pourcentage (« 20 »). */
export function rateToPercent(rate: number | null | undefined): string {
  if (rate === null || rate === undefined) return '';
  return String(Math.round(rate * 10_000) / 100);
}
