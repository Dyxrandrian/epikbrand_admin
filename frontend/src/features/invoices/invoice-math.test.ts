import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  percentToBasisPoints,
  percentToRate,
  previewDocument,
  rateToPercent,
  toApiNumber,
  type LineDraft,
} from './invoice-math';

const line = (overrides: Partial<LineDraft> = {}): LineDraft => ({
  quantity: '1',
  unit_price: '100',
  vat_percent: '20',
  discount_type: 'none',
  discount_value: '',
  ...overrides,
});
const NO_DISCOUNT = { type: 'none', value: '' } as const;

describe('aperçu des montants d’une facture (miroir du serveur, R26)', () => {
  it('calcule HT, TVA et TTC en centimes', () => {
    const preview = previewDocument([line({ quantity: '2', unit_price: '1000,50' })], NO_DISCOUNT);
    expect(preview.subtotal).toBe(200_100);
    expect(preview.totalVat).toBe(40_020);
    expect(preview.totalTtc).toBe(240_120);
    expect(preview.incomplete).toBe(false);
  });

  it('arrondit la TVA à la moitié supérieure', () => {
    const preview = previewDocument([line({ unit_price: '0,05', vat_percent: '10' })], NO_DISCOUNT);
    expect(preview.totalVat).toBe(1); // 0,5 centime → 1
  });

  it('applique la remise de ligne en pourcentage', () => {
    const preview = previewDocument(
      [line({ discount_type: 'percent', discount_value: '10' })],
      NO_DISCOUNT,
    );
    expect(preview.lines[0]).toMatchObject({ gross: 10_000, discount: 1_000, total: 9_000 });
  });

  it('répartit la remise globale au prorata des taux de TVA', () => {
    const preview = previewDocument(
      [
        line({ unit_price: '100', vat_percent: '20' }),
        line({ unit_price: '50', vat_percent: '0' }),
      ],
      { type: 'amount', value: '15' },
    );
    expect(preview.discount).toBe(1_500);
    expect(preview.vat).toEqual([
      { rate: 0, base: 4_500, vat: 0 },
      { rate: 0.2, base: 9_000, vat: 1_800 },
    ]);
    expect(preview.totalHt).toBe(13_500);
    expect(preview.totalTtc).toBe(15_300);
  });

  it('signale une remise de ligne supérieure au montant', () => {
    const preview = previewDocument(
      [line({ discount_type: 'amount', discount_value: '200' })],
      NO_DISCOUNT,
    );
    expect(preview.lines[0]).toMatchObject({ total: null, discountTooHigh: true });
    expect(preview.incomplete).toBe(true);
  });

  it('ignore une remise globale supérieure au sous-total', () => {
    const preview = previewDocument([line()], { type: 'amount', value: '200' });
    expect(preview.globalDiscountTooHigh).toBe(true);
    expect(preview.discount).toBe(0);
    expect(preview.totalHt).toBe(10_000);
  });

  it('marque l’aperçu incomplet si une saisie est illisible', () => {
    const preview = previewDocument([line({ quantity: 'deux' }), line()], NO_DISCOUNT);
    expect(preview.incomplete).toBe(true);
    expect(preview.lines[0]).toMatchObject({ gross: null, total: null });
    expect(preview.subtotal).toBe(10_000);
  });
});

describe('conversions pour l’API', () => {
  it('pourcentages et taux', () => {
    expect(percentToBasisPoints('20')).toBe(2000n);
    expect(percentToBasisPoints('101')).toBeNull();
    expect(percentToRate('5,5')).toBe(0.055);
    expect(rateToPercent(0.2)).toBe('20');
    expect(rateToPercent(null)).toBe('');
  });
  it('montants saisis', () => {
    expect(toApiNumber('12,5')).toBe(12.5);
    expect(toApiNumber('n/a')).toBe(0);
  });
});

/* ---------- Concordance avec le serveur ---------- */

interface SharedCase {
  name: string;
  lines: {
    quantity: number;
    unit_price: number;
    vat_rate: number;
    discount_type: 'percent' | 'amount' | null;
    discount_value: number;
  }[];
  discount: { type: 'percent' | 'amount' | null; value: number };
  expected: {
    subtotal_ht: number;
    discount: number;
    total_ht: number;
    vat: { rate: number; base: number; vat: number }[];
    total_vat: number;
    total_ttc: number;
  };
}

/** Cas partagés avec le calcul officiel (backend/src/services/invoices/invoice-calculator.spec.ts). */
const shared = JSON.parse(
  readFileSync(resolve(process.cwd(), '../backend/src/testing/cases/invoice-cases.json'), 'utf8'),
) as { cases: SharedCase[] };

describe('l’aperçu donne exactement les montants du serveur', () => {
  const cents = (value: number) => Math.round(value * 100);
  it.each(shared.cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const preview = previewDocument(
      c.lines.map((l) => ({
        quantity: String(l.quantity),
        unit_price: String(l.unit_price),
        vat_percent: String(l.vat_rate * 100),
        discount_type: l.discount_type ?? 'none',
        discount_value: String(l.discount_value),
      })),
      { type: c.discount.type ?? 'none', value: String(c.discount.value) },
    );
    expect(preview.incomplete).toBe(false);
    expect({
      subtotal: preview.subtotal,
      discount: preview.discount,
      totalHt: preview.totalHt,
      vat: preview.vat,
      totalVat: preview.totalVat,
      totalTtc: preview.totalTtc,
    }).toEqual({
      subtotal: cents(c.expected.subtotal_ht),
      discount: cents(c.expected.discount),
      totalHt: cents(c.expected.total_ht),
      vat: c.expected.vat.map((g) => ({ rate: g.rate, base: cents(g.base), vat: cents(g.vat) })),
      totalVat: cents(c.expected.total_vat),
      totalTtc: cents(c.expected.total_ttc),
    });
  });
});
