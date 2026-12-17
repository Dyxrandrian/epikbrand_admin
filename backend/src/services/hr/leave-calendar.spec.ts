import { describe, expect, it } from 'vitest';
import {
  addDays,
  dayOrdinal,
  eachDay,
  isWorkingDay,
  leaveHalfDaysByYear,
  slotEnd,
  slotStart,
  spanDays,
  sumHalves,
} from './leave-calendar.js';

const span = (
  startDate: string,
  endDate: string,
  startHalfDay = false,
  endHalfDay = false,
) => ({
  startDate,
  endDate,
  startHalfDay,
  endHalfDay,
});
const days = (byYear: Map<number, number>) => sumHalves(byYear) / 2;

describe('décompte des congés (miroir de leave-math.ts côté frontend)', () => {
  it('ne compte que les jours ouvrés', () => {
    // jeudi 17 → lundi 21 décembre 2026
    expect(days(leaveHalfDaysByYear(span('2026-12-17', '2026-12-21')))).toBe(3);
  });

  it('compte les demi-journées de début et de fin', () => {
    expect(
      days(leaveHalfDaysByYear(span('2026-12-17', '2026-12-21', true, true))),
    ).toBe(2);
    expect(
      days(leaveHalfDaysByYear(span('2026-12-17', '2026-12-17', true))),
    ).toBe(0.5);
  });

  it('répartit par année civile', () => {
    expect([...leaveHalfDaysByYear(span('2026-12-31', '2027-01-04'))]).toEqual([
      [2026, 2],
      [2027, 4],
    ]);
  });

  it('un week-end seul ne décompte rien', () => {
    expect(leaveHalfDaysByYear(span('2026-12-19', '2026-12-20')).size).toBe(0);
  });

  it('traverse le 29 février', () => {
    expect(days(leaveHalfDaysByYear(span('2028-02-28', '2028-03-01')))).toBe(3);
  });
});

describe('outils de calendrier', () => {
  it('jours ouvrés', () => {
    expect(isWorkingDay('2026-12-18')).toBe(true); // vendredi
    expect(isWorkingDay('2026-12-19')).toBe(false); // samedi
  });

  it('dates et durées', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
    expect(dayOrdinal('2000-01-01')).toBe(0);
    expect(spanDays('2026-12-17', '2026-12-17')).toBe(1);
    expect(eachDay('2026-12-30', '2027-01-01')).toEqual([
      '2026-12-30',
      '2026-12-31',
      '2027-01-01',
    ]);
  });

  it('créneaux de demi-journées : chevauchement détectable', () => {
    // Matin du 18 = 2n, après-midi = 2n + 1
    expect(slotEnd('2026-12-18', true)).toBe(slotStart('2026-12-18', false));
    expect(slotStart('2026-12-18', true)).toBe(slotEnd('2026-12-18', true) + 1);
    // Une demande qui finit le 18 à midi et une qui commence le 18 après-midi ne se recoupent pas.
    expect(slotEnd('2026-12-18', true) < slotStart('2026-12-18', true)).toBe(
      true,
    );
  });
});
