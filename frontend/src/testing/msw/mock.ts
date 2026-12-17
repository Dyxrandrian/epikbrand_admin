import { http, HttpResponse, type JsonBodyType } from 'msw';
import type { paths } from '@/api/schema';
import { assertContract, type HttpMethod } from '../contract';

/** Même base que l'application en mode test : l'API sur l'origine de la page (voir vitest.config.ts). */
export const API_BASE = 'http://localhost:5173/api/v1';

/** Chemins du contrat qui acceptent cette méthode (openapi-typescript note les autres « ?: never »). */
type PathFor<M extends HttpMethod> = {
  [P in keyof paths]: [paths[P][M & keyof paths[P]]] extends [undefined] ? never : P;
}[keyof paths];

export interface RecordedRequest {
  url: URL;
  body: unknown;
  headers: Headers;
}

interface MockOptions {
  headers?: Record<string, string>;
  /** Appelé à chaque requête reçue, pour vérifier ce que l'application a envoyé. */
  onRequest?: (request: RecordedRequest) => void;
  /** Ne répond qu'une fois (les suivantes passent au gestionnaire suivant). */
  once?: boolean;
}

/** « /clients/{id} » → « /clients/:id » (syntaxe des chemins MSW). */
const toMswPath = (path: string) => `${API_BASE}${path.replace(/\{(\w+)\}/g, ':$1')}`;

/**
 * Simule une réponse de l'API. Le chemin est vérifié à la compilation (routes du contrat) et la
 * réponse à l'exécution (statut déclaré, corps conforme au schéma) : une simulation qui ne
 * respecte pas openapi.yaml fait échouer le test qui la déclare.
 */
export function mock<M extends HttpMethod>(
  method: M,
  path: PathFor<M>,
  status: number,
  body?: JsonBodyType,
  options: MockOptions = {},
) {
  // Enveloppe d'erreur : le serveur y répète le statut (ErrorResponse.statusCode).
  if (
    body &&
    typeof body === 'object' &&
    !Array.isArray(body) &&
    'error' in body &&
    !('statusCode' in body)
  ) {
    body = { statusCode: status, ...body };
  }
  assertContract(method, path, status, body);
  const respond = async ({ request }: { request: Request }) => {
    if (options.onRequest) {
      const text = await request.clone().text();
      let parsed: unknown = text;
      try {
        parsed = text ? JSON.parse(text) : undefined;
      } catch {
        /* corps non JSON (multipart…) : gardé tel quel */
      }
      options.onRequest({ url: new URL(request.url), body: parsed, headers: request.headers });
    }
    if (body === undefined) return new HttpResponse(null, { status, headers: options.headers });
    return HttpResponse.json(body, { status, headers: options.headers });
  };
  return http[method](toMswPath(path), respond, { once: options.once });
}

/** Enveloppe d'erreur du backend (schéma ErrorResponse). */
export const apiError = (code: string, message = '', extra: Record<string, unknown> = {}) => ({
  error: { code, message, ...extra },
});
