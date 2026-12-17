import { describe, expect, it } from 'vitest';
import {
  BusinessRuleException,
  ValidationFailedException,
} from '../../exceptions/index.js';
import { itemsTotal, lineTotal, resolveAmounts } from './expense-amounts.js';

describe('resolveAmounts : HT + (taux, montant de TVA ou TTC)', () => {
  it('TVA par taux, arrondie au centime', () => {
    expect(resolveAmounts({ ht: 100, vatRate: 0.2 })).toEqual({
      amountHt: 100,
      vatAmount: 20,
      amountTtc: 120,
    });
    expect(resolveAmounts({ ht: 0.05, vatRate: 0.1 })).toEqual({
      amountHt: 0.05,
      vatAmount: 0.01,
      amountTtc: 0.06,
    });
  });

  it('TVA en montant', () => {
    expect(resolveAmounts({ ht: 100, vatAmount: 5.5 })).toEqual({
      amountHt: 100,
      vatAmount: 5.5,
      amountTtc: 105.5,
    });
  });

  it('TVA déduite du TTC payé', () => {
    expect(resolveAmounts({ ht: 100, ttc: 118 })).toEqual({
      amountHt: 100,
      vatAmount: 18,
      amountTtc: 118,
    });
  });

  it('montant de TVA et TTC ensemble : ils doivent concorder', () => {
    expect(resolveAmounts({ ht: 100, vatAmount: 20, ttc: 120 }).amountTtc).toBe(
      120,
    );
    expect(() => resolveAmounts({ ht: 100, vatAmount: 20, ttc: 121 })).toThrow(
      expect.objectContaining({ code: 'AMOUNT_MISMATCH' }),
    );
  });

  it('refuse un TTC inférieur au HT', () => {
    expect(() => resolveAmounts({ ht: 100, ttc: 99.99 })).toThrow(
      /ne peut pas être inférieur/,
    );
  });

  it('refuse un taux combiné à un montant ou un TTC', () => {
    expect(() =>
      resolveAmounts({ ht: 100, vatRate: 0.2, vatAmount: 20 }),
    ).toThrow(ValidationFailedException);
    expect(() => resolveAmounts({ ht: 100, vatRate: 0.2, ttc: 120 })).toThrow(
      ValidationFailedException,
    );
  });

  it('sans TVA indiquée : TVA nulle (null compte comme absent)', () => {
    expect(
      resolveAmounts({ ht: 42, vatRate: null, vatAmount: null, ttc: null }),
    ).toEqual({
      amountHt: 42,
      vatAmount: 0,
      amountTtc: 42,
    });
  });

  it('refuse un TTC au-delà de numeric(12,2)', () => {
    expect(() =>
      resolveAmounts({ ht: 9_999_999_999.99, vatRate: 0.2 }),
    ).toThrow(BusinessRuleException);
  });
});

describe('lignes de dépense', () => {
  it('quantité × prix unitaire, arrondi au centime', () => {
    expect(lineTotal(1.5, 33.33)).toBe(50);
    expect(lineTotal(3, 0.1)).toBe(0.3); // 0,30000000000000004 en flottant
  });

  it('additionne les lignes et refuse un total trop élevé', () => {
    expect(
      itemsTotal([
        { quantity: 2, unitPrice: 10.25 },
        { quantity: 1, unitPrice: 0.5 },
      ]),
    ).toBe(21);
    expect(itemsTotal([])).toBe(0);
    expect(() =>
      itemsTotal([{ quantity: 2, unitPrice: 9_999_999_999.99 }]),
    ).toThrow(/trop élevé/);
  });
});
