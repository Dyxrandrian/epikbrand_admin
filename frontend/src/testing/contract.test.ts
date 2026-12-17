import { describe, expect, it } from 'vitest';
import { assertContract, ContractError, contractOperations } from './contract';
import { companyProfile, companyUsage, profile, sessionTokens } from './msw/fixtures';
import { apiError } from './msw/mock';

describe('vérification des simulations contre openapi.yaml', () => {
  it('lit le contrat', () => {
    expect(contractOperations().length).toBeGreaterThan(100);
  });

  it('accepte des réponses conformes', () => {
    expect(() => assertContract('get', '/me', 200, { data: profile() })).not.toThrow();
    expect(() =>
      assertContract('post', '/auth/login', 200, { data: sessionTokens() }),
    ).not.toThrow();
    expect(() => assertContract('get', '/company', 200, { data: companyProfile() })).not.toThrow();
    expect(() =>
      assertContract('get', '/company/usage', 200, { data: companyUsage() }),
    ).not.toThrow();
    expect(() =>
      assertContract('post', '/auth/refresh', 401, {
        statusCode: 401,
        ...apiError('UNAUTHENTICATED'),
      }),
    ).not.toThrow();
  });

  it('refuse une route ou une méthode absente du contrat', () => {
    expect(() => assertContract('get', '/route-inventee', 200, {})).toThrow(ContractError);
    expect(() => assertContract('delete', '/me', 204, undefined)).toThrow(/n'existe pas/);
  });

  it('refuse un statut non déclaré', () => {
    expect(() => assertContract('get', '/me', 418, {})).toThrow(/statut non déclaré/);
  });

  it('refuse un corps mal formé', () => {
    // uuid invalide, booléen attendu
    expect(() =>
      assertContract('get', '/me', 200, { data: { ...profile(), id: 'pas-un-uuid' } }),
    ).toThrow(/non conforme/);
    expect(() =>
      assertContract('get', '/me', 200, { data: { ...profile(), is_verified: 'oui' } }),
    ).toThrow(/non conforme/);
    // enveloppe { data } manquante
    expect(() => assertContract('post', '/auth/login', 200, sessionTokens())).toThrow(
      /non conforme/,
    );
  });

  it('admet null là où le contrat dit nullable', () => {
    expect(() =>
      assertContract('get', '/me', 200, { data: profile({ avatar_url: null, company_id: null }) }),
    ).not.toThrow();
  });
});
