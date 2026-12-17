import { describe, expect, it } from 'vitest';
import {
  applyRate,
  divRound,
  fromCents,
  roundToCents,
  sameAmount,
  toBasisPoints,
  toCents,
} from './money.js';

describe('money : centimes entiers', () => {
  it.each([
    [12, 1200n],
    [12.34, 1234n],
    [0.29, 29n], // 0,29 × 100 = 28,999… en flottant
    [1.005, 101n], // 100,4999… en flottant : la moitié doit monter
    [2.675, 268n],
    [1234.565, 123457n],
    [999_999_999_999.99, 99_999_999_999_999n],
    [0, 0n],
  ])('toCents(%d) = %s', (value, cents) => {
    expect(toCents(value)).toBe(cents);
  });

  it('arrondit la moitié en s’éloignant de zéro, aussi pour les négatifs', () => {
    expect(toCents(-1.005)).toBe(-101n);
    expect(toCents(-0.004)).toBe(0n);
    expect(roundToCents(-12.345)).toBe(-12.35);
  });

  it('accepte l’écriture exponentielle des très petits nombres', () => {
    expect(toCents(1e-7)).toBe(0n);
    expect(toBasisPoints(5e-5)).toBe(1n);
  });

  it('refuse NaN et l’infini', () => {
    expect(() => toCents(Number.NaN)).toThrow(RangeError);
    expect(() => toCents(Number.POSITIVE_INFINITY)).toThrow(RangeError);
  });

  it('convertit les taux en points de base', () => {
    expect(toBasisPoints(0.2)).toBe(2000n);
    expect(toBasisPoints(0.055)).toBe(550n);
    expect(toBasisPoints(1)).toBe(10_000n);
  });

  it('divise en arrondissant la moitié loin de zéro', () => {
    expect(divRound(150n, 100n)).toBe(2n);
    expect(divRound(149n, 100n)).toBe(1n);
    expect(divRound(-150n, 100n)).toBe(-2n);
    expect(divRound(-149n, 100n)).toBe(-1n);
    expect(() => divRound(1n, 0n)).toThrow(RangeError);
  });

  it('applique un taux au centime près', () => {
    expect(applyRate(1005n, 0.2)).toBe(201n);
    expect(applyRate(5n, 0.1)).toBe(1n); // 0,5 centime → 1
  });

  it('compare et restitue les montants', () => {
    expect(sameAmount(0.1 + 0.2, 0.3)).toBe(true);
    expect(sameAmount(10, 10.01)).toBe(false);
    expect(fromCents(123457n)).toBe(1234.57);
    expect(roundToCents(1.005)).toBe(1.01);
  });
});
