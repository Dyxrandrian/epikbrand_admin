/**
 * Relais Cloudflare Pages : le navigateur appelle `/api/…` sur l'adresse du frontend, et cette
 * fonction transmet à l'API (Render). Frontend et API ont ainsi la même origine : le cookie de
 * session est un cookie du site lui-même, que Safari ne bloque pas, et chaque espace a le sien.
 *
 * Variables du projet Pages (Production ET Preview), lues à l'exécution :
 * - API_ORIGIN   : adresse de l'API, ex. https://tupleo-api.onrender.com
 * - PROXY_SECRET : même valeur que sur l'API ; prouve que l'adresse du visiteur vient d'ici.
 */
interface RelayContext {
  request: Request;
  env: { API_ORIGIN?: string; PROXY_SECRET?: string };
}

const failure = (status: number, code: string, message: string) =>
  Response.json({ statusCode: status, error: { code, message } }, { status });

export async function onRequest({ request, env }: RelayContext): Promise<Response> {
  if (!env.API_ORIGIN) {
    return failure(
      503,
      'RELAY_NOT_CONFIGURED',
      'API_ORIGIN manque dans le projet Cloudflare Pages.',
    );
  }
  const incoming = new URL(request.url);
  const target = new URL(incoming.pathname + incoming.search, env.API_ORIGIN);
  // Mauvais réglage : la fonction s'appellerait elle-même en boucle.
  if (target.host === incoming.host) {
    return failure(
      508,
      'RELAY_LOOP',
      'API_ORIGIN doit être l’adresse de l’API, pas celle du site.',
    );
  }

  const headers = new Headers([...request.headers]);
  headers.delete('host');
  // Jamais repris du visiteur : il pourrait se faire passer pour une autre adresse.
  headers.delete('x-proxy-secret');
  headers.delete('x-proxy-client-ip');
  const clientIp = request.headers.get('cf-connecting-ip');
  if (env.PROXY_SECRET && clientIp) {
    headers.set('x-proxy-secret', env.PROXY_SECRET);
    headers.set('x-proxy-client-ip', clientIp);
  }

  const hasBody = request.method !== 'GET' && request.method !== 'HEAD';
  try {
    // La réponse est transmise en flux : téléchargements et notifications en direct (SSE) compris.
    return await fetch(target, {
      method: request.method,
      headers,
      redirect: 'manual',
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
    } as RequestInit);
  } catch {
    return failure(502, 'BAD_GATEWAY', 'L’API ne répond pas.');
  }
}
