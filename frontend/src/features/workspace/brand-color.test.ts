import { describe, expect, it } from 'vitest';
import { contrast, legibleOn, mix, readableOn } from './brand-color';

describe('couleurs de marque blanche (WCAG)', () => {
  it('mesure le contraste', () => {
    expect(contrast('#000000', '#ffffff')).toBeCloseTo(21, 0);
    expect(contrast('#777777', '#777777')).toBe(1);
  });
  it('choisit un texte lisible sur la couleur', () => {
    expect(readableOn('#ffffff')).toBe('#111827');
    expect(readableOn('#106c5d')).toBe('#ffffff');
  });
  it('ajuste une couleur trop claire jusqu’à 4,5:1', () => {
    const adjusted = legibleOn('#facc15', '#ffffff');
    expect(contrast(adjusted, '#ffffff')).toBeGreaterThanOrEqual(4.5);
    expect(legibleOn('#1e3a8a', '#ffffff')).toBe('#1e3a8a'); // déjà lisible : inchangée
  });
  it('mélange deux couleurs', () => {
    expect(mix('#000000', '#ffffff', 0.5)).toBe('#808080');
  });
});
