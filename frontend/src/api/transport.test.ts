import { http, HttpResponse } from 'msw';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './client';
import { configureAuth } from './auth-bridge';
import { useConnectivity } from './connectivity';
import { isApiError } from './api-error';
import { unwrap } from './unwrap';
import { assertContract } from '@/testing/contract';
import { profile } from '@/testing/msw/fixtures';
import { API_BASE, apiError, mock } from '@/testing/msw/mock';
import { server } from '@/testing/msw/server';

const expired = { statusCode: 401, ...apiError('TOKEN_EXPIRED', 'Jeton expiré.') };
const me = { data: profile() };
// Ce gestionnaire choisit sa réponse selon le jeton : on vérifie donc ses deux réponses à la main.
assertContract('get', '/me', 401, expired);
assertContract('get', '/me', 200, me);

function authWith(initial: string, renewed: string) {
  let token = initial;
  const refresh = vi.fn(async () => {
    await new Promise((resolve) => setTimeout(resolve, 20));
    token = renewed;
    return true;
  });
  const onSessionExpired = vi.fn();
  configureAuth({ getAccessToken: () => token, refresh, onSessionExpired });
  return { refresh, onSessionExpired };
}

afterEach(() => {
  configureAuth({
    getAccessToken: () => null,
    refresh: async () => false,
    onSessionExpired: () => {},
  });
});

describe('transport : jeton expiré (R6, R11)', () => {
  it('renouvelle une seule fois pour plusieurs requêtes et les rejoue', async () => {
    const seen: string[] = [];
    server.use(
      http.get(`${API_BASE}/me`, ({ request }) => {
        const authorization = request.headers.get('Authorization') ?? '';
        seen.push(authorization);
        return authorization === 'Bearer neuf'
          ? HttpResponse.json(me)
          : HttpResponse.json(expired, { status: 401 });
      }),
    );
    const { refresh } = authWith('ancien', 'neuf');

    const [a, b] = await Promise.all([api.GET('/me'), api.GET('/me')]);

    expect(unwrap(a).id).toBe(me.data.id);
    expect(unwrap(b).id).toBe(me.data.id);
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(seen.filter((value) => value === 'Bearer neuf')).toHaveLength(2);
  });

  it('termine la session si le renouvellement échoue', async () => {
    server.use(mock('get', '/me', 401, apiError('TOKEN_EXPIRED')));
    const onSessionExpired = vi.fn();
    configureAuth({ getAccessToken: () => 'ancien', refresh: async () => false, onSessionExpired });

    const result = await api.GET('/me');

    expect(result.response.status).toBe(401);
    expect(onSessionExpired).toHaveBeenCalledTimes(1);
  });

  it('ne renouvelle pas sur un 401 d’identifiants (connexion)', async () => {
    const { refresh } = authWith('ancien', 'neuf');
    server.use(mock('post', '/auth/login', 401, apiError('INVALID_CREDENTIALS')));

    const result = await api.POST('/auth/login', { body: { email: 'a@b.test', password: 'x' } });

    expect(result.response.status).toBe(401);
    expect(refresh).not.toHaveBeenCalled();
  });

  it('n’envoie jamais de cookie hors /auth (R10)', async () => {
    let credentialsSent: string | null = null;
    server.use(
      mock('get', '/me', 200, me, {
        onRequest: ({ headers }) => {
          credentialsSent = headers.get('cookie');
        },
      }),
    );
    authWith('jeton', 'jeton');
    await api.GET('/me');
    expect(credentialsSent).toBeNull();
  });
});

describe('transport : liaison avec le serveur (bandeau de connexion)', () => {
  it('une passerelle en panne (502) rend l’API injoignable, la réponse suivante la rétablit', async () => {
    server.use(
      mock('get', '/me', 502, apiError('BAD_GATEWAY'), { once: true }),
      mock('get', '/me', 200, me),
    );
    authWith('jeton', 'jeton');

    await api.GET('/me');
    expect(useConnectivity.getState().status).toBe('unreachable');

    await api.GET('/me');
    expect(useConnectivity.getState()).toMatchObject({ status: 'online', restored: true });
  });

  it('une panne réseau devient une ApiError NETWORK_ERROR sans statut', async () => {
    server.use(http.get(`${API_BASE}/me`, () => HttpResponse.error()));
    authWith('jeton', 'jeton');

    const error = await api.GET('/me').catch((caught: unknown) => caught);

    expect(isApiError(error) && error.code).toBe('NETWORK_ERROR');
    expect(useConnectivity.getState().status).toBe('unreachable');
  });
});
