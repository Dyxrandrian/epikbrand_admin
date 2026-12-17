import type { DataSource } from 'typeorm';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { FileStorage } from '../files/storage/file-storage.js';
import { HealthService } from './health.service.js';

function service(db: () => Promise<unknown>, storage: () => Promise<void>) {
  return new HealthService(
    { query: db } as unknown as DataSource,
    { check: storage } as unknown as FileStorage,
  );
}
const ok = () => Promise.resolve();

describe('HealthService', () => {
  afterEach(() => vi.useRealTimers());

  it('tout répond : ok', async () => {
    await expect(service(ok, ok).run()).resolves.toEqual({
      ok: true,
      checks: { database: 'ok', storage: 'ok' },
    });
  });

  it('base de données en panne : en erreur, sans détail exposé', async () => {
    const result = await service(
      () => Promise.reject(new Error('connexion refusée 10.0.0.5')),
      ok,
    ).run();
    expect(result).toEqual({
      ok: false,
      checks: { database: 'error', storage: 'ok' },
    });
    expect(JSON.stringify(result)).not.toContain('10.0.0.5');
  });

  it('stockage qui ne répond plus : en erreur après le délai, la sonde ne reste pas suspendue', async () => {
    vi.useFakeTimers();
    const pending = service(ok, () => new Promise<void>(() => {})).run();
    await vi.advanceTimersByTimeAsync(3100);
    await expect(pending).resolves.toEqual({
      ok: false,
      checks: { database: 'ok', storage: 'error' },
    });
  });

  it('un seul élément vérifié à la demande', async () => {
    const db = vi.fn(ok);
    const storage = vi.fn(ok);
    await expect(service(db, storage).run('storage')).resolves.toEqual({
      ok: true,
      checks: { storage: 'ok' },
    });
    expect(db).not.toHaveBeenCalled();
  });
});
