import { describe, expect, it } from 'vitest';
import { eachDay, previewSpan, shiftMonth, startOfWeek } from './leave-math';

const span = (start: string, end: string, startHalf = false, endHalf = false) => ({
  start_date: start,
  end_date: end,
  start_half_day: startHalf,
  end_half_day: endHalf,
});

describe('décompte d’un congé (miroir du serveur)', () => {
  it('ne compte que les jours ouvrés', () => {
    // jeudi 17 → lundi 21 décembre 2026 : jeudi, vendredi, lundi
    expect(previewSpan(span('2026-12-17', '2026-12-21'))).toMatchObject({ problem: null, days: 3 });
  });
  it('compte les demi-journées de début et de fin', () => {
    expect(previewSpan(span('2026-12-17', '2026-12-21', true, true)).days).toBe(2);
  });
  it('répartit par année civile', () => {
    expect(previewSpan(span('2026-12-31', '2027-01-04')).byYear).toEqual([
      { year: 2026, days: 1 },
      { year: 2027, days: 2 },
    ]);
  });
  it.each([
    [span('2026-12-21', '2026-12-17'), 'end_before_start'],
    [span('2026-12-17', '2026-12-17', true, true), 'same_day_halves'],
    [span('2026-01-01', '2027-06-01'), 'too_long'],
    [span('2026-12', '2026-12-17'), 'incomplete'],
  ])('signale les saisies impossibles (%#)', (input, problem) => {
    expect(previewSpan(input).problem).toBe(problem);
  });
});

describe('périodes du calendrier', () => {
  it('lundi de la semaine, mois voisin, liste des jours', () => {
    expect(startOfWeek('2026-12-17')).toBe('2026-12-14');
    expect(shiftMonth('2026-01-31', 1)).toBe('2026-02-01');
    expect(eachDay('2026-12-30', '2027-01-02')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
      '2027-01-02',
    ]);
  });
});
