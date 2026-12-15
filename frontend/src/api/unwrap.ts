import { ApiError, CLIENT_ERROR_CODES } from './api-error';
import type { components } from './schema';

export type PaginationMeta = components['schemas']['PaginationMeta'];

/** Une page de liste : les éléments et la pagination, telle que l'API la décrit (R8). */
export interface Page<T, M = PaginationMeta> {
  items: T[];
  meta: M;
}

/** Résultat d'un appel openapi-fetch : `data` en cas de succès, `error` (corps déjà lu) sinon. */
interface FetchResult<D> {
  data?: D;
  error?: unknown;
  response: Response;
}

function failure(result: FetchResult<unknown>): ApiError {
  if (!result.response.ok) return ApiError.fromResponse(result.response, result.error);
  return new ApiError({
    status: result.response.status,
    code: CLIENT_ERROR_CODES.invalidResponse,
    message: '',
  });
}

/** Déballe `{ data }` ; lève une `ApiError` si la réponse est en échec. */
export function unwrap<T>(result: FetchResult<{ data: T }>): T {
  if (!result.response.ok || result.data === undefined) throw failure(result);
  return result.data.data;
}

/** Déballe `{ data: [...], meta }` d'une liste paginée. */
export function unwrapPage<T, M>(result: FetchResult<{ data: T[]; meta: M }>): Page<T, M> {
  if (!result.response.ok || result.data === undefined) throw failure(result);
  return { items: result.data.data, meta: result.data.meta };
}

/** Pour les réponses sans contenu utile (204, accusé de réception). */
export function unwrapVoid(result: FetchResult<unknown>): void {
  if (!result.response.ok) throw failure(result);
}
