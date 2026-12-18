import { describe, expect, it } from 'vitest';
import { databaseSsl } from './database.config.js';

describe('connexion chiffrée à la base', () => {
  it('obligatoire et vérifiée sur Neon, sans réglage', () => {
    expect(databaseSsl({ DB_HOST: 'ep-x.eu-central-1.aws.neon.tech' })).toEqual({ rejectUnauthorized: true });
  });
  it('désactivée en local', () => {
    expect(databaseSsl({ DB_HOST: 'localhost' })).toBe(false);
    expect(databaseSsl({ DB_HOST: 'localhost', DB_SSL: '' })).toBe(false);
  });
  it('DB_SSL tranche explicitement', () => {
    expect(databaseSsl({ DB_HOST: 'db.exemple.test', DB_SSL: 'true' })).toEqual({ rejectUnauthorized: true });
    expect(databaseSsl({ DB_HOST: 'ep-x.neon.tech', DB_SSL: 'false' })).toBe(false);
  });
});
