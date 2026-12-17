import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { data, startHarness, type Harness } from './harness.js';

interface SalaryLine {
  code: string;
  type: 'earning' | 'deduction';
  amount: number;
  base_amount: number | null;
}
interface Salary {
  id: string;
  user_id: string;
  month: string;
  status: string;
  gross_salary: number;
  total_deductions: number;
  net_salary: number;
  notes?: string | null;
  items?: SalaryLine[];
  lines?: SalaryLine[];
}

const MONTH = '2026-11';

/**
 * Paie : règles Madagascar 2026, rémunération, génération du mois, montants du bulletin, accès
 * (chacun ne voit que ses bulletins, jamais ceux d'une autre entreprise), paiement.
 */
describe('paie', () => {
  let h: Harness;
  let salary: Salary;

  beforeAll(async () => {
    h = await startHarness('payroll');
    const admin = h.http(h.a.users.admin);
    await admin.post('/payroll/rules/presets/mg-2026').expect((r) => expect([200, 201]).toContain(r.status));
    await admin
      .put(`/payroll/compensations/${h.a.users.collaborator.id}`, { base_salary: 1_000_000, dependents_count: 2 })
      .expect(200);
    await admin.post('/salaries/generate', { month: MONTH }).expect(200);

    const list = await admin.get(`/salaries?month=${MONTH}&user_id=${h.a.users.collaborator.id}`).expect(200);
    const [first] = data<Salary[]>(list);
    salary = data<Salary>(await admin.get(`/salaries/${first.id}`).expect(200));
  });
  afterAll(() => h.close());

  it('calcule le bulletin avec CNaPS, OSTIE et IRSA', () => {
    expect(salary).toMatchObject({
      month: MONTH,
      status: 'pending',
      gross_salary: 1_000_000,
      total_deductions: 119_500,
      net_salary: 880_500,
    });
    const lines = salary.items ?? salary.lines ?? [];
    const amount = (code: string) => lines.find((line) => line.code === code)?.amount;
    expect(amount('CNAPS')).toBe(10_000);
    expect(amount('OSTIE')).toBe(10_000);
    expect(amount('IRSA')).toBe(99_500);
  });

  it('ne génère qu’un bulletin par personne et par mois', async () => {
    await h.http(h.a.users.admin).post('/salaries/generate', { month: MONTH }).expect(200);
    const list = await h
      .http(h.a.users.admin)
      .get(`/salaries?month=${MONTH}&user_id=${h.a.users.collaborator.id}`)
      .expect(200);
    expect(data<Salary[]>(list)).toHaveLength(1);
  });

  it('« mes bulletins » : invisible tant qu’il n’est pas payé', async () => {
    const mine = await h.http(h.a.users.collaborator).get('/salaries/mine').expect(200);
    expect(data<Salary[]>(mine).map((s) => s.id)).not.toContain(salary.id);
  });

  it('un autre membre de l’entreprise ne voit pas ce bulletin', async () => {
    const mine = await h.http(h.a.users.manager).get('/salaries/mine').expect(200);
    expect(data<Salary[]>(mine).map((s) => s.id)).not.toContain(salary.id);
    const direct = await h.http(h.a.users.manager).get(`/salaries/${salary.id}`);
    expect([403, 404]).toContain(direct.status);
  });

  it('une autre entreprise ne le voit pas', async () => {
    const response = await h.http(h.b.users.admin).get(`/salaries/${salary.id}`);
    expect(response.status).toBe(404);
  });

  it('se paie une fois, puis ne s’annule plus', async () => {
    const admin = h.http(h.a.users.admin);
    const paid = await admin.post(`/salaries/${salary.id}/pay`, { method: 'virement' }).expect(200);
    expect(data<Salary>(paid).status).toBe('paid');
    expect((await admin.post(`/salaries/${salary.id}/pay`, { method: 'virement' })).status).toBe(409);
    expect((await admin.post(`/salaries/${salary.id}/cancel`)).status).toBe(409);
  });

  it('« mes bulletins » : visible une fois payé, sans les notes internes', async () => {
    const mine = await h.http(h.a.users.collaborator).get('/salaries/mine').expect(200);
    const list = data<Salary[]>(mine);
    expect(list.map((s) => s.id)).toContain(salary.id);
    expect(list.every((s) => s.user_id === h.a.users.collaborator.id)).toBe(true);
    expect(list.every((s) => !('notes' in s))).toBe(true);
  });
});
