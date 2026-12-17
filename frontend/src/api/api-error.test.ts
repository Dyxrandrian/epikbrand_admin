import { describe, expect, it } from 'vitest';
import { ApiError, CLIENT_ERROR_CODES, isApiError } from './api-error';

const response = (status: number, headers: Record<string, string> = {}) =>
  new Response(null, { status, headers });

describe('ApiError (R6, R7)', () => {
  it('lit l’enveloppe d’erreur du serveur', () => {
    const error = ApiError.fromResponse(response(422), {
      statusCode: 422,
      error: {
        code: 'VALIDATION_FAILED',
        message: 'Données invalides.',
        details: [
          { field: 'email', message: 'Adresse invalide.' },
          { field: 'email', message: 'Second message ignoré.' },
          { field: 'name', message: 'Obligatoire.' },
        ],
      },
    });
    expect(error.code).toBe('VALIDATION_FAILED');
    expect(error.is('VALIDATION_FAILED')).toBe(true);
    expect(error.fieldErrors()).toEqual({ email: 'Adresse invalide.', name: 'Obligatoire.' });
  });

  it('se replie sur un code d’après le statut si le corps est inattendu (proxy, page HTML)', () => {
    expect(ApiError.fromResponse(response(502), '<html>').code).toBe('INTERNAL_ERROR');
    expect(ApiError.fromResponse(response(404), null).code).toBe('NOT_FOUND');
    expect(ApiError.fromResponse(response(429), {}).code).toBe('TOO_MANY_REQUESTS');
  });

  it('lit Retry-After en secondes', () => {
    expect(
      ApiError.fromResponse(response(429, { 'Retry-After': '30' }), {}).retryAfterSeconds,
    ).toBe(30);
  });

  it('distingue une panne réseau (pas de statut HTTP)', () => {
    const error = ApiError.transport(CLIENT_ERROR_CODES.network, new TypeError('fetch failed'));
    expect(error.isTransport).toBe(true);
    expect(error.status).toBe(0);
    expect(isApiError(error)).toBe(true);
    expect(isApiError(new Error('x'))).toBe(false);
  });
});
