import { env } from '@/config/env';
import { workspaceHeaders } from '@/config/workspace';
import { ApiError, CLIENT_ERROR_CODES } from './api-error';
import { getAccessToken, notifySessionExpired, refreshSession } from './auth-bridge';

/** Un envoi de 25 Mo sur une connexion lente : délai plus large que les autres requêtes. */
const UPLOAD_TIMEOUT_MS = 10 * 60_000;
const EXPIRED_CODES: ReadonlySet<string> = new Set(['UNAUTHENTICATED', 'TOKEN_EXPIRED']);

export interface UploadProgress {
  loaded: number;
  total: number;
  /** De 0 à 1. */
  ratio: number;
}

interface UploadOptions {
  /** Chemin de l'API, ex. `/files`. */
  path: string;
  /** Recréé à chaque essai : un FormData ne se renvoie pas après un rejeu. */
  form: () => FormData;
  onProgress?: (progress: UploadProgress) => void;
  signal?: AbortSignal;
}

interface RawResult {
  status: number;
  body: unknown;
  retryAfter: string | null;
}

function parseBody(text: string): unknown {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

function send(
  { path, form, onProgress, signal }: UploadOptions,
  token: string | null,
): Promise<RawResult> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${env.apiUrl}${path}`);
    xhr.timeout = UPLOAD_TIMEOUT_MS;
    xhr.responseType = 'text';
    xhr.setRequestHeader('Accept', 'application/json');
    if (token) xhr.setRequestHeader('Authorization', `Bearer ${token}`);
    for (const [name, value] of Object.entries(workspaceHeaders()))
      xhr.setRequestHeader(name, value);

    xhr.upload.onprogress = (event) => {
      if (!onProgress || !event.lengthComputable) return;
      onProgress({ loaded: event.loaded, total: event.total, ratio: event.loaded / event.total });
    };
    xhr.onload = () =>
      resolve({
        status: xhr.status,
        body: parseBody(xhr.responseText),
        retryAfter: xhr.getResponseHeader('Retry-After'),
      });
    xhr.onerror = () =>
      reject(ApiError.transport(CLIENT_ERROR_CODES.network, new Error('Upload failed')));
    xhr.ontimeout = () =>
      reject(ApiError.transport(CLIENT_ERROR_CODES.timeout, new Error('Upload timeout')));
    xhr.onabort = () => reject(new DOMException('Upload aborted', 'AbortError'));

    if (signal?.aborted) {
      reject(new DOMException('Upload aborted', 'AbortError'));
      return;
    }
    signal?.addEventListener('abort', () => xhr.abort(), { once: true });
    xhr.send(form());
  });
}

function errorCode(body: unknown): string | null {
  if (typeof body !== 'object' || body === null || !('error' in body)) return null;
  const error = (body as { error: unknown }).error;
  if (typeof error !== 'object' || error === null || !('code' in error)) return null;
  const code = (error as { code: unknown }).code;
  return typeof code === 'string' ? code : null;
}

/**
 * Envoi multipart avec progression. `fetch` ne rapporte pas l'avancement d'un envoi : c'est la seule
 * requête qui ne passe pas par le client openapi-fetch (R6), mais elle reprend les mêmes règles que son
 * transport : jeton d'accès, un renouvellement sur 401 de jeton périmé, erreurs normalisées en ApiError.
 *
 * Le stockage (disque, R2, S3…) est entièrement caché par l'API : le navigateur n'envoie qu'à `/files`.
 */
export async function uploadMultipart(options: UploadOptions): Promise<unknown> {
  const token = getAccessToken();
  let result = await send(options, token);

  if (result.status === 401 && token !== null && EXPIRED_CODES.has(errorCode(result.body) ?? '')) {
    const current = getAccessToken();
    if (current !== null && current !== token) {
      result = await send(options, current);
    } else if (await refreshSession()) {
      result = await send(options, getAccessToken());
    } else {
      notifySessionExpired();
    }
  }

  if (result.status >= 200 && result.status < 300) return result.body;
  const headers = new Headers();
  if (result.retryAfter) headers.set('Retry-After', result.retryAfter);
  // Statut 0 impossible ici (onerror l'a déjà traité) ; Response exige un statut de 200 à 599.
  const status = result.status >= 200 && result.status <= 599 ? result.status : 500;
  throw ApiError.fromResponse(new Response(null, { status, headers }), result.body);
}
