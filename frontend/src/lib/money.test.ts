import { describe, expect, it } from 'vitest';
import { applyRate, fromCents, sumCents, toCents } from './money';

describe('toCents (R26 : centimes entiers)', () => {
  it.each([
    ['12', 1200],
    ['12,5', 1250],
    ['12.345', 1235], // moitié vers l'extérieur
    ['12.344', 1234],
    ['0.004', 0],
    ['-1.5', -150],
    [' 1 000,50 ', 100050],
    [12.345, 1235],
  ])('%s → %i', (input, expected) => {
    expect(toCents(input)).toBe(expected);
  });

  it.each(['abc', '', '1,2,3', Number.NaN])('« %s » est illisible', (input) => {
    expect(toCents(input)).toBeNull();
  });
});

describe('opérations en centimes', () => {
  it('applique un taux en arrondissant au centime', () => {
    expect(applyRate(1005, 0.2)).toBe(201);
  });
  it('additionne et reconvertit', () => {
    expect(sumCents([100, 250, 5])).toBe(355);
    expect(fromCents(355)).toBe(3.55);
  });
});
