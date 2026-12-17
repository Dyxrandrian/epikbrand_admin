import { describe, expect, it } from 'vitest';
import { parseAmount, parseRate } from './import-values.js';

describe('parseAmount (montants lus dans un CSV)', () => {
  it.each([
    ['1 234,56', 1234.56],
    ['1.234,56', 1234.56],
    ['1,234.56', 1234.56],
    ['1234', 1234],
    ['1.234', 1234], // séparateur de milliers
    ['12,5', 12.5],
    ['150 000 MGA', 150000],
    ['-45,10 €', -45.1],
    ['1.005,005', 1005.01], // arrondi au centime sur l'écriture décimale
  ])('« %s » → %d', (raw, value) => {
    expect(parseAmount(raw)).toBe(value);
  });

  it.each(['', 'abc', '12a', null, undefined])(
    '« %s » est illisible',
    (raw) => {
      expect(parseAmount(raw)).toBeNull();
    },
  );
});

describe('parseRate (taux de TVA lus dans un CSV)', () => {
  it.each([
    ['20 %', 0.2],
    ['20%', 0.2], // écriture du modèle CSV fourni
    ['20', 0.2],
    ['5,5 %', 0.055],
    ['0,2', 0.2],
    ['0.055', 0.055], // parseAmount y aurait lu 55
    ['0', 0],
    ['100 %', 1],
  ])('« %s » → %d', (raw, rate) => {
    expect(parseRate(raw)).toBe(rate);
  });

  it.each(['', 'vingt', '120 %', '-5 %', '20 %%', null])('« %s » est refusé', (raw) => {
    expect(parseRate(raw)).toBeNull();
  });
});
