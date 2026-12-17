import { describe, expect, it } from 'vitest';
import { SalaryItemType } from '../../enums/app.enums.js';
import { RuleBase, RuleType } from '../../enums/payroll.enums.js';
import { PAYROLL_PRESETS } from './payroll-presets.js';
import {
  computePayslip,
  type EngineRule,
  type ManualLine,
} from './payroll-engine.js';

/** Règles « Madagascar 2026 » livrées avec l'application : CNaPS, OSTIE (1 %, plafond 2 400 000), IRSA. */
const MG_2026: EngineRule[] = PAYROLL_PRESETS[0].rules.map((rule, index) => ({
  ...rule,
  id: `regle-${index}`,
}));

const rule = (overrides: Partial<EngineRule>): EngineRule => ({
  id: null,
  code: 'REGLE',
  label: 'Règle',
  itemType: SalaryItemType.DEDUCTION,
  ruleType: RuleType.RATE,
  baseKind: RuleBase.BASE_SALARY,
  rate: null,
  fixedAmount: null,
  baseCap: null,
  roundingStep: null,
  brackets: null,
  familyReduction: 0,
  minimumAmount: null,
  reducesTaxableIncome: false,
  position: 0,
  ...overrides,
});

const amountOf = (result: ReturnType<typeof computePayslip>, code: string) =>
  result.lines.find((line) => line.code === code)?.amount;

describe('bulletin avec les règles Madagascar 2026', () => {
  it('salaire moyen, deux personnes à charge', () => {
    const result = computePayslip({
      baseSalary: 1_000_000,
      dependents: 2,
      rules: MG_2026,
      manualLines: [],
    });
    expect(amountOf(result, 'CNAPS')).toBe(10_000);
    expect(amountOf(result, 'OSTIE')).toBe(10_000);
    // Imposable : 1 000 000 − 20 000 = 980 000. Tranches : 2 500 + 10 000 + 15 000 + 76 000 = 103 500,
    // moins 2 × 2 000 par personne à charge.
    expect(amountOf(result, 'IRSA')).toBe(99_500);
    expect(result.lines.find((l) => l.code === 'IRSA')?.baseAmount).toBe(
      980_000,
    );
    expect(result).toMatchObject({
      gross: 1_000_000,
      totalDeductions: 119_500,
      net: 880_500,
    });
  });

  it('petit salaire : minimum de perception de l’IRSA', () => {
    const result = computePayslip({
      baseSalary: 300_000,
      dependents: 0,
      rules: MG_2026,
      manualLines: [],
    });
    expect(amountOf(result, 'IRSA')).toBe(3_000);
    expect(result.net).toBe(291_000);
  });

  it('haut salaire : cotisations plafonnées, dernière tranche à 25 %', () => {
    const result = computePayslip({
      baseSalary: 5_000_000,
      dependents: 0,
      rules: MG_2026,
      manualLines: [],
    });
    expect(amountOf(result, 'CNAPS')).toBe(24_000);
    expect(result.lines.find((l) => l.code === 'CNAPS')?.baseAmount).toBe(
      2_400_000,
    );
    // Imposable 4 952 000 : 2 500 + 10 000 + 15 000 + 680 000 + 238 000.
    expect(amountOf(result, 'IRSA')).toBe(945_500);
    expect(result.net).toBe(4_006_500);
  });

  it('l’imposable est arrondi à la centaine inférieure', () => {
    const result = computePayslip({
      baseSalary: 1_000_090,
      dependents: 0,
      rules: MG_2026,
      manualLines: [],
    });
    // 1 000 090 − 2 × 10 000,90 = 980 088,20 → 980 000
    expect(result.lines.find((l) => l.code === 'IRSA')?.baseAmount).toBe(
      980_000,
    );
  });

  it('les personnes à charge ne font jamais passer l’IRSA sous le minimum', () => {
    const result = computePayslip({
      baseSalary: 420_000,
      dependents: 10,
      rules: MG_2026,
      manualLines: [],
    });
    expect(amountOf(result, 'IRSA')).toBe(3_000);
  });
});

describe('moteur de paie', () => {
  it('ordonne les règles par position puis par code', () => {
    const result = computePayslip({
      baseSalary: 1000,
      dependents: 0,
      rules: [
        rule({ code: 'B', rate: 0.01, position: 2 }),
        rule({ code: 'A', rate: 0.01, position: 2 }),
        rule({ code: 'Z', rate: 0.01, position: 1 }),
      ],
      manualLines: [],
    });
    expect(result.lines.map((l) => l.code)).toEqual(['Z', 'A', 'B']);
  });

  it('les gains s’ajoutent au brut, les retenues se calculent sur le brut', () => {
    const result = computePayslip({
      baseSalary: 1000,
      dependents: 0,
      rules: [
        rule({
          code: 'PRIME',
          itemType: SalaryItemType.EARNING,
          ruleType: RuleType.FIXED,
          fixedAmount: 200,
        }),
        rule({ code: 'ANC', itemType: SalaryItemType.EARNING, rate: 0.05 }),
        rule({ code: 'RET', baseKind: RuleBase.GROSS, rate: 0.1 }),
      ],
      manualLines: [],
    });
    expect(result).toMatchObject({
      gross: 1250,
      totalDeductions: 125,
      net: 1125,
    });
  });

  it('ignore une règle sans montant (base nulle, gain à zéro)', () => {
    const result = computePayslip({
      baseSalary: 0,
      dependents: 0,
      rules: [
        rule({ code: 'RET', rate: 0.1 }),
        rule({ code: 'MIN', rate: 0.1, minimumAmount: 50 }),
      ],
      manualLines: [],
    });
    expect(result.lines).toEqual([]);
    expect(result.net).toBe(0);
  });

  it('accepte les lignes manuelles cohérentes et refuse les autres', () => {
    const bonus: ManualLine = {
      type: SalaryItemType.EARNING,
      code: 'BONUS',
      label: 'Prime exceptionnelle',
      baseAmount: 1000,
      rate: 0.1,
      amount: 100,
    };
    const result = computePayslip({
      baseSalary: 1000,
      dependents: 0,
      rules: [],
      manualLines: [bonus],
    });
    expect(result.gross).toBe(1100);
    expect(result.lines[0]).toMatchObject({ isManual: true, ruleId: null });

    expect(() =>
      computePayslip({
        baseSalary: 1000,
        dependents: 0,
        rules: [],
        manualLines: [{ ...bonus, amount: 99 }],
      }),
    ).toThrow(expect.objectContaining({ code: 'AMOUNT_MISMATCH' }));
  });

  it('refuse un net négatif', () => {
    expect(() =>
      computePayslip({
        baseSalary: 100,
        dependents: 0,
        rules: [],
        manualLines: [
          {
            type: SalaryItemType.DEDUCTION,
            code: 'AVANCE',
            label: 'Avance',
            baseAmount: null,
            rate: null,
            amount: 150,
          },
        ],
      }),
    ).toThrow(expect.objectContaining({ code: 'NEGATIVE_NET' }));
  });

  it('refuse un barème progressif en gain', () => {
    expect(() =>
      computePayslip({
        baseSalary: 1000,
        dependents: 0,
        rules: [
          rule({
            itemType: SalaryItemType.EARNING,
            ruleType: RuleType.PROGRESSIVE,
            brackets: [],
          }),
        ],
        manualLines: [],
      }),
    ).toThrow(/barème progressif/);
  });

  it('refuse un brut au-delà de numeric(12,2)', () => {
    expect(() =>
      computePayslip({
        baseSalary: 10_000_000_000,
        dependents: 0,
        rules: [],
        manualLines: [],
      }),
    ).toThrow(/brut est trop élevé/);
  });
});
