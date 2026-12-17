import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { DiscountType } from '../../enums/app.enums.js';
import { BusinessRuleException } from '../../exceptions/index.js';
import {
  computeDocument,
  lineInputOf,
  MAX_AMOUNT,
  type LineInput,
} from './invoice-calculator.js';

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

/** Mêmes cas que l'aperçu du frontend (invoice-math.test.ts) : les deux calculs doivent concorder. */
const { cases } = JSON.parse(
  readFileSync(
    resolve(import.meta.dirname, '../../testing/cases/invoice-cases.json'),
    'utf8',
  ),
) as { cases: SharedCase[] };

const discountType = (
  type: 'percent' | 'amount' | null,
): DiscountType | null =>
  type === 'percent'
    ? DiscountType.PERCENT
    : type === 'amount'
      ? DiscountType.AMOUNT
      : null;

const line = (overrides: Partial<LineInput> = {}): LineInput => ({
  quantity: 1,
  unitPrice: 100,
  vatRate: 0.2,
  discountType: null,
  discountValue: 0,
  ...overrides,
});
const NO_DISCOUNT = { type: null, value: 0 };

describe('computeDocument : cas partagés avec le frontend', () => {
  it.each(cases.map((c) => [c.name, c] as const))('%s', (_name, c) => {
    const result = computeDocument(
      c.lines.map((l) => ({
        quantity: l.quantity,
        unitPrice: l.unit_price,
        vatRate: l.vat_rate,
        discountType: discountType(l.discount_type),
        discountValue: l.discount_value,
      })),
      { type: discountType(c.discount.type), value: c.discount.value },
    );
    expect({
      subtotal_ht: result.subtotalHt,
      discount: result.discountAmount,
      total_ht: result.totalHt,
      vat: result.vatBreakdown.map((g) => ({
        rate: g.rate,
        base: g.baseHt,
        vat: g.vat,
      })),
      total_vat: result.totalVat,
      total_ttc: result.totalTtc,
    }).toEqual(c.expected);
  });
});

describe('computeDocument : invariants', () => {
  it('le TTC vaut toujours HT + TVA, et la remise répartie vaut la remise globale', () => {
    const result = computeDocument(
      [
        line({ unitPrice: 333.33, vatRate: 0.2 }),
        line({ unitPrice: 77.77, vatRate: 0.1, quantity: 3 }),
        line({ unitPrice: 12.01, vatRate: 0 }),
      ],
      { type: DiscountType.PERCENT, value: 7.5 },
    );
    const bases = result.vatBreakdown.reduce(
      (sum, g) => sum + Math.round(g.baseHt * 100),
      0,
    );
    expect(bases).toBe(Math.round(result.totalHt * 100));
    expect(Math.round(result.totalTtc * 100)).toBe(
      Math.round(result.totalHt * 100) + Math.round(result.totalVat * 100),
    );
  });

  it('détaille chaque ligne', () => {
    const result = computeDocument(
      [
        line({
          quantity: 2,
          unitPrice: 50,
          discountType: DiscountType.AMOUNT,
          discountValue: 10,
        }),
      ],
      NO_DISCOUNT,
    );
    expect(result.lines).toEqual([
      { grossHt: 100, discountAmount: 10, totalHt: 90 },
    ]);
  });

  it('un document sans ligne vaut zéro', () => {
    expect(computeDocument([], NO_DISCOUNT)).toMatchObject({
      subtotalHt: 0,
      totalTtc: 0,
      vatBreakdown: [],
    });
  });
});

describe('computeDocument : refus', () => {
  it('une remise de ligne supérieure à son montant', () => {
    expect(() =>
      computeDocument(
        [line({ discountType: DiscountType.AMOUNT, discountValue: 100.01 })],
        NO_DISCOUNT,
      ),
    ).toThrow(/remise de la ligne 1 dépasse/);
  });

  it('une remise globale supérieure au total', () => {
    expect(() =>
      computeDocument([line()], { type: DiscountType.AMOUNT, value: 100.01 }),
    ).toThrow(/remise globale dépasse/);
  });

  it('une ligne ou un total au-delà de numeric(14,2)', () => {
    expect(() =>
      computeDocument(
        [line({ quantity: 2, unitPrice: MAX_AMOUNT })],
        NO_DISCOUNT,
      ),
    ).toThrow(BusinessRuleException);
    expect(() =>
      computeDocument(
        [line({ unitPrice: MAX_AMOUNT, vatRate: 0.2 })],
        NO_DISCOUNT,
      ),
    ).toThrow(/total du document est trop élevé/);
  });

  it('une remise en pourcentage au-delà de 100 % (déjà refusée par normalizeDiscount)', () => {
    expect(() =>
      computeDocument(
        [line({ discountType: DiscountType.PERCENT, discountValue: 150 })],
        NO_DISCOUNT,
      ),
    ).toThrow(/remise de la ligne 1 dépasse/);
    expect(() =>
      computeDocument([line()], { type: DiscountType.PERCENT, value: 150 }),
    ).toThrow(/remise globale dépasse/);
  });
});

it('lineInputOf ne garde que les champs du calcul', () => {
  expect(
    lineInputOf({
      quantity: 2,
      unitPrice: 5,
      vatRate: 0.2,
      discountType: null,
      discountValue: 0,
      extra: 1,
    } as never),
  ).toEqual({
    quantity: 2,
    unitPrice: 5,
    vatRate: 0.2,
    discountType: null,
    discountValue: 0,
  });
});
