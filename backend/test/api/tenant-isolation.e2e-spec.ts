import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { data, errorCode, startHarness, type Harness } from './harness.js';

/**
 * Isolation entre entreprises : ce que l'entreprise A crée est introuvable pour B (404, comme une
 * ressource inexistante : on ne révèle même pas son existence), absent de ses listes, et B ne peut
 * pas s'y référer dans ses propres créations.
 */
describe('isolation entre entreprises', () => {
  let h: Harness;
  const ids: Record<string, string> = {};

  beforeAll(async () => {
    h = await startHarness('tenant');
    const adminA = h.http(h.a.users.admin);

    const client = await adminA.post('/clients', { company_name: 'Client secret de A' }).expect(201);
    ids.client = data<{ id: string }>(client).id;

    const project = await adminA
      .post('/projects', { client_id: ids.client, title: 'Projet secret de A' })
      .expect(201);
    ids.project = data<{ id: string }>(project).id;

    const invoice = await adminA
      .post('/invoices', {
        type: 'invoice',
        client_id: ids.client,
        items: [{ description: 'Mission', quantity: 1, unit_price: 1000 }],
      })
      .expect(201);
    ids.invoice = data<{ id: string }>(invoice).id;

    const expense = await adminA
      .post('/expenses', {
        title: 'Dépense secrète de A',
        supplier_name: 'Fournisseur A',
        amount_ht: 100,
        expense_date: '2026-12-01',
      })
      .expect(201);
    ids.expense = data<{ id: string }>(expense).id;

    ids.user = h.a.users.collaborator.id;
  });
  afterAll(() => h.close());

  const resources = [
    { name: 'client', path: '/clients', patch: { company_name: 'Piraté', version: 1 } },
    { name: 'project', path: '/projects', patch: { title: 'Piraté', version: 1 } },
    { name: 'invoice', path: '/invoices', patch: { notes: 'Piraté', version: 1 } },
    { name: 'expense', path: '/expenses', patch: { title: 'Piraté' } },
    { name: 'user', path: '/users', patch: { job_title: 'Piraté' } },
  ];

  describe.each(resources)('$name de A, vu par l’administrateur de B', ({ name, path, patch }) => {
    it('lecture : 404', async () => {
      const response = await h.http(h.b.users.admin).get(`${path}/${ids[name]}`);
      expect(response.status).toBe(404);
      expect(errorCode(response)).toBe('NOT_FOUND');
    });

    it('modification : 404, et rien n’a changé chez A', async () => {
      const response = await h.http(h.b.users.admin).patch(`${path}/${ids[name]}`, patch);
      expect(response.status).toBe(404);
      const still = await h.http(h.a.users.admin).get(`${path}/${ids[name]}`).expect(200);
      expect(JSON.stringify(data(still))).not.toContain('Piraté');
    });

    it('suppression : 404, et l’élément existe toujours chez A', async () => {
      const response = await h.http(h.b.users.admin).delete(`${path}/${ids[name]}`);
      expect(response.status).toBe(404);
      await h.http(h.a.users.admin).get(`${path}/${ids[name]}`).expect(200);
    });

    it('liste : absent', async () => {
      const response = await h.http(h.b.users.admin).get(`${path}?per_page=100`).expect(200);
      expect(data<{ id: string }[]>(response).map((item) => item.id)).not.toContain(ids[name]);
    });
  });

  it('B ne peut pas rattacher un projet au client de A', async () => {
    const response = await h
      .http(h.b.users.admin)
      .post('/projects', { client_id: ids.client, title: 'Projet de B' });
    expect(response.status).toBe(422);
    expect(errorCode(response)).toBe('INVALID_REFERENCE');
  });

  it('B ne peut pas facturer le client de A', async () => {
    const response = await h.http(h.b.users.admin).post('/invoices', {
      type: 'invoice',
      client_id: ids.client,
      items: [{ description: 'Mission', quantity: 1, unit_price: 1000 }],
    });
    expect(response.status).toBe(422);
    expect(errorCode(response)).toBe('INVALID_REFERENCE');
  });

  it('B ne peut pas encaisser un paiement sur la facture de A', async () => {
    const response = await h
      .http(h.b.users.admin)
      .post(`/invoices/${ids.invoice}/payments`, { amount: 10, method: 'virement' });
    expect(response.status).toBe(404);
  });

  it('la recherche globale de B ne trouve rien de A', async () => {
    const response = await h.http(h.b.users.admin).get('/search?q=secret').expect(200);
    expect(JSON.stringify(response.body)).not.toMatch(/secret de A|secrète de A/i);
  });

  it('un jeton de A ne donne accès qu’aux données de A', async () => {
    const response = await h.http(h.a.users.admin).get('/clients?per_page=100').expect(200);
    expect(data<{ id: string }[]>(response).map((c) => c.id)).toContain(ids.client);
  });
});
