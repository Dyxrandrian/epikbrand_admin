import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { data, errorCode, startHarness, type Harness } from './harness.js';

interface Invoice {
  id: string;
  invoice_number: string | null;
  status: string;
  total_ht: number;
  total_vat: number;
  total_ttc: number;
  amount_paid: number;
  balance_due: number;
}

/** Facture : création, émission (numéro définitif), paiements partiels, dépassement, concurrence. */
describe('factures', () => {
  let h: Harness;
  let clientId: string;
  beforeAll(async () => {
    h = await startHarness('invoices');
    const client = await h.http(h.a.users.admin).post('/clients', { company_name: 'Client facturé' }).expect(201);
    clientId = data<{ id: string }>(client).id;
  });
  afterAll(() => h.close());

  const admin = () => h.http(h.a.users.admin);

  async function issuedInvoice(unitPrice = 150_000, quantity = 2): Promise<Invoice> {
    const created = await admin()
      .post('/invoices', {
        type: 'invoice',
        client_id: clientId,
        vat_rate: 0.2,
        items: [{ description: 'Prestation', quantity, unit_price: unitPrice }],
      })
      .expect(201);
    const draft = data<Invoice>(created);
    expect(draft).toMatchObject({ status: 'draft', invoice_number: null });
    const issued = await admin().post(`/invoices/${draft.id}/issue`).expect(200);
    return data<Invoice>(issued);
  }

  const pay = (id: string, amount: number, headers: Record<string, string> = {}) =>
    admin().post(`/invoices/${id}/payments`, { amount, method: 'virement' }).set(headers);

  const read = async (id: string) => data<Invoice>(await admin().get(`/invoices/${id}`).expect(200));

  it('calcule les montants côté serveur et attribue un numéro à l’émission', async () => {
    const invoice = await issuedInvoice();
    expect(invoice).toMatchObject({ total_ht: 300_000, total_vat: 60_000, total_ttc: 360_000, status: 'sent' });
    expect(invoice.invoice_number).toMatch(/^FAC-\d{4}-\d{4}$/);
  });

  it('numérote sans trou ni doublon', async () => {
    const numbers = await Promise.all([issuedInvoice(), issuedInvoice(), issuedInvoice()]).then((list) =>
      list.map((invoice) => Number(invoice.invoice_number?.slice(-4))),
    );
    expect(new Set(numbers).size).toBe(3);
    const sorted = [...numbers].sort((x, y) => x - y);
    expect(sorted[2] - sorted[0]).toBe(2);
  });

  it('un document émis n’est plus modifiable', async () => {
    const invoice = await issuedInvoice();
    const response = await admin().patch(`/invoices/${invoice.id}`, {
      version: 99,
      items: [{ description: 'Autre', quantity: 1, unit_price: 1 }],
    });
    expect([409, 422]).toContain(response.status);
    expect((await read(invoice.id)).total_ttc).toBe(360_000);
  });

  it('paiements partiels puis solde', async () => {
    const invoice = await issuedInvoice();
    await pay(invoice.id, 100_000).expect(201);
    expect(await read(invoice.id)).toMatchObject({ amount_paid: 100_000, balance_due: 260_000, status: 'sent' });

    await pay(invoice.id, 260_000).expect(201);
    expect(await read(invoice.id)).toMatchObject({ amount_paid: 360_000, balance_due: 0, status: 'paid' });
  });

  it('refuse un paiement supérieur au reste à payer', async () => {
    const invoice = await issuedInvoice();
    const response = await pay(invoice.id, 360_000.01);
    expect(response.status).toBe(422);
    expect(errorCode(response)).toBe('PAYMENT_EXCEEDS_BALANCE');
  });

  it('deux paiements simultanés du solde : un seul passe', async () => {
    const invoice = await issuedInvoice();
    const results = await Promise.all([pay(invoice.id, 360_000), pay(invoice.id, 360_000)]);
    // Le verrou de ligne fait passer le second après le premier : facture déjà soldée (409),
    // ou solde dépassé (422) selon l'ordre d'arrivée. Jamais deux paiements.
    const statuses = results.map((r) => r.status).sort((x, y) => x - y);
    expect(statuses[0]).toBe(201);
    expect([409, 422]).toContain(statuses[1]);
    expect(await read(invoice.id)).toMatchObject({ amount_paid: 360_000, status: 'paid' });
  });

  it('un double clic (même clé d’idempotence) n’enregistre qu’un paiement', async () => {
    const invoice = await issuedInvoice();
    const key = randomUUID();
    const first = await pay(invoice.id, 50_000, { 'Idempotency-Key': key }).expect(201);
    const second = await pay(invoice.id, 50_000, { 'Idempotency-Key': key }).expect(201);
    expect(second.headers['idempotent-replayed']).toBe('true');
    expect(data(second)).toEqual(data(first));
    expect((await read(invoice.id)).amount_paid).toBe(50_000);
  });

  it('refuse un paiement sur un brouillon', async () => {
    const created = await admin()
      .post('/invoices', {
        type: 'invoice',
        client_id: clientId,
        items: [{ description: 'Brouillon', quantity: 1, unit_price: 100 }],
      })
      .expect(201);
    const response = await pay(data<Invoice>(created).id, 10);
    expect(response.status).toBe(409);
  });
});
