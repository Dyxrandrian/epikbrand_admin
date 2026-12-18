import { afterEach, describe, expect, it, vi } from 'vitest';
import { onRequest } from '../../functions/api/[[path]]';

const SITE = 'https://epikbrand.tupleo-demo.pages.dev';
const env = { API_ORIGIN: 'https://tupleo-api.onrender.com', PROXY_SECRET: 'secret' };

function stubApi(response: () => Response | Promise<Response>) {
  const api = vi.fn(async (_url: URL, _init: RequestInit) => response());
  vi.stubGlobal('fetch', api);
  return api;
}
afterEach(() => vi.unstubAllGlobals());

describe('relais /api (Cloudflare Pages)', () => {
  it('transmet chemin, paramètres, méthode, corps et en-têtes de l’application', async () => {
    const api = stubApi(() => Response.json({ data: 1 }, { status: 201 }));
    const response = await onRequest({
      env,
      request: new Request(`${SITE}/api/v1/clients?q=a%20b`, {
        method: 'POST',
        body: '{"company_name":"A"}',
        headers: { 'X-Workspace': 'epikbrand', 'CF-Connecting-IP': '203.0.113.7' },
      }),
    });
    expect(response.status).toBe(201);
    const [url, init] = api.mock.calls[0]!;
    expect(String(url)).toBe('https://tupleo-api.onrender.com/api/v1/clients?q=a%20b');
    expect(init.method).toBe('POST');
    expect(await new Response(init.body).text()).toBe('{"company_name":"A"}');
    const headers = init.headers as Headers;
    expect(headers.get('x-workspace')).toBe('epikbrand');
    expect(headers.get('x-proxy-client-ip')).toBe('203.0.113.7');
    expect(headers.get('x-proxy-secret')).toBe('secret');
  });

  it('ignore une adresse ou un secret fournis par le visiteur', async () => {
    const api = stubApi(() => new Response());
    await onRequest({
      env: { API_ORIGIN: env.API_ORIGIN },
      request: new Request(`${SITE}/api/v1/me`, {
        headers: { 'X-Proxy-Client-IP': '1.2.3.4', 'X-Proxy-Secret': 'devine' },
      }),
    });
    const headers = api.mock.calls[0]![1].headers as Headers;
    expect(headers.has('x-proxy-client-ip')).toBe(false);
    expect(headers.has('x-proxy-secret')).toBe(false);
  });

  it('répond clairement si l’API est injoignable ou mal réglée', async () => {
    stubApi(() => Promise.reject(new TypeError('connexion refusée')));
    const request = () => new Request(`${SITE}/api/v1/me`);
    expect((await onRequest({ env, request: request() })).status).toBe(502);
    expect((await onRequest({ env: {}, request: request() })).status).toBe(503);
    expect((await onRequest({ env: { API_ORIGIN: SITE }, request: request() })).status).toBe(508);
  });
});
