import { describe, expect, it } from 'vitest';
import { can } from './permissions';

describe('can (R17 : droits issus des x-roles du contrat)', () => {
  it('suit les rôles déclarés', () => {
    expect(can('admin', 'POST /invoices/{id}/payments')).toBe(true);
    expect(can('manager', 'POST /invoices/{id}/payments')).toBe(true);
    expect(can('collaborator', 'POST /invoices/{id}/payments')).toBe(false);
    expect(can('manager', 'DELETE /invoices/{id}/payments/{paymentId}')).toBe(false);
  });
  it('applique les règles fines', () => {
    expect(can('manager', 'tasks.manage')).toBe(true);
    expect(can('collaborator', 'tasks.manage')).toBe(false);
  });
  it('réserve la console au super-administrateur, quel que soit le rôle', () => {
    expect(can('admin', 'POST /platform/companies')).toBe(false);
    expect(can('collaborator', 'POST /platform/companies', true)).toBe(true);
  });
  it('refuse sans rôle reconnu', () => {
    expect(can(undefined, 'GET /me')).toBe(false);
    expect(can('root', 'GET /me')).toBe(false);
  });
});
