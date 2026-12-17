import { describe, expect, it } from 'vitest';
import { lineCents, previewExpense } from './expense-math';

const base = {
  useLines: false,
  lines: [],
  amountHt: '100',
  vatMode: 'rate' as const,
  vatValue: '20',
};

describe('aperçu des montants d’une dépense (miroir du serveur)', () => {
  it('TVA par taux', () => {
    expect(previewExpense(base)).toMatchObject({ ht: 10_000, vat: 2_000, ttc: 12_000 });
  });
  it('TVA déduite du TTC payé', () => {
    expect(previewExpense({ ...base, vatMode: 'ttc', vatValue: '110' })).toMatchObject({
      vat: 1_000,
      ttc: 11_000,
      ttcBelowHt: false,
    });
  });
  it('signale un TTC inférieur au HT', () => {
    expect(previewExpense({ ...base, vatMode: 'ttc', vatValue: '90' })).toMatchObject({
      vat: null,
      ttcBelowHt: true,
    });
  });
  it('TVA nulle si rien n’est saisi, comme le serveur', () => {
    expect(previewExpense({ ...base, vatValue: '' })).toMatchObject({ vat: 0, ttc: 10_000 });
  });
  it('refuse un taux au-delà de 100 %', () => {
    expect(previewExpense({ ...base, vatValue: '120' }).vat).toBeNull();
  });
  it('additionne les lignes (quantité × prix, arrondi au centime)', () => {
    expect(lineCents({ quantity: '2', unit_price: '10.005' })).toBe(2_002n);
    const preview = previewExpense({
      ...base,
      useLines: true,
      lines: [
        { quantity: '2', unit_price: '10' },
        { quantity: '1', unit_price: '5' },
      ],
    });
    expect(preview.lines).toEqual([2_000, 500]);
    expect(preview.ht).toBe(2_500);
  });
  it('n’affiche pas de total tant qu’une ligne est illisible', () => {
    const preview = previewExpense({
      ...base,
      useLines: true,
      lines: [{ quantity: '', unit_price: '10' }],
    });
    expect(preview).toMatchObject({ ht: null, ttc: null });
  });
});
