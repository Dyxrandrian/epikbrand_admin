import { z } from 'zod';
import type { components } from './schema';

export type ErrorDetail = components['schemas']['ErrorDetail'];

/**
 * Codes produits par le client quand aucune réponse exploitable n'est arrivée.
 * Les autres codes viennent du serveur (voir `x-known-codes` dans openapi.yaml).
 */
export const CLIENT_ERROR_CODES = {
  network: 'NETWORK_ERROR',
  timeout: 'TIMEOUT',
  invalidResponse: 'INVALID_RESPONSE',
} as const;

/** Forme d'erreur du backend, validée à l'exécution : un proxy ou une panne peut renvoyer autre chose. */
const errorBodySchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    details: z
      .array(
        z.object({
          field: z.string().optional(),
          reason: z.string().optional(),
          message: z.string().optional(),
        }),
      )
      .optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
  }),
});

/** Code de repli quand le corps n'est pas l'enveloppe d'erreur attendue (proxy, page HTML…). */
function fallbackCode(status: number): string {
  if (status === 401) return 'UNAUTHENTICATED';
  if (status === 403) return 'FORBIDDEN';
  if (status === 404) return 'NOT_FOUND';
  if (status === 409) return 'CONFLICT';
  if (status === 413) return 'FILE_TOO_LARGE';
  if (status === 429) return 'TOO_MANY_REQUESTS';
  if (status >= 500) return 'INTERNAL_ERROR';
  return 'BAD_REQUEST';
}

/** `Retry-After` accepte un nombre de secondes ou une date HTTP. */
function parseRetryAfter(value: string | null): number | null {
  if (!value) return null;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  return Number.isNaN(date) ? null : Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

interface ApiErrorInit {
  status: number;
  code: string;
  message: string;
  details?: readonly ErrorDetail[];
  meta?: Readonly<Record<string, unknown>>;
  retryAfterSeconds?: number | null;
  cause?: unknown;
}

/**
 * Type d'erreur unique de l'application (R6). On réagit d'après `code` (R7) ;
 * `message` est le texte du serveur, déjà en français, vide si le serveur n'en a pas donné.
 */
export class ApiError extends Error {
  override readonly name = 'ApiError';
  /** Statut HTTP ; 0 quand la requête n'a pas abouti (réseau, délai dépassé). */
  readonly status: number;
  readonly code: string;
  readonly details: readonly ErrorDetail[];
  readonly meta: Readonly<Record<string, unknown>>;
  /** Délai demandé par le serveur sur un 429, en secondes. */
  readonly retryAfterSeconds: number | null;

  constructor(init: ApiErrorInit) {
    super(init.message, init.cause === undefined ? undefined : { cause: init.cause });
    this.status = init.status;
    this.code = init.code;
    this.details = init.details ?? [];
    this.meta = init.meta ?? {};
    this.retryAfterSeconds = init.retryAfterSeconds ?? null;
  }

  /** Construit l'erreur à partir d'une réponse en échec et de son corps déjà lu. */
  static fromResponse(response: Response, body: unknown): ApiError {
    const parsed = errorBodySchema.safeParse(body);
    const retryAfterSeconds = parseRetryAfter(response.headers.get('Retry-After'));
    if (!parsed.success) {
      return new ApiError({
        status: response.status,
        code: fallbackCode(response.status),
        message: '',
        retryAfterSeconds,
      });
    }
    const { code, message, details, meta } = parsed.data.error;
    return new ApiError({
      status: response.status,
      code,
      message,
      details,
      meta,
      retryAfterSeconds,
    });
  }

  /** Requête qui n'a pas abouti : pas de statut HTTP. */
  static transport(
    code: (typeof CLIENT_ERROR_CODES)['network' | 'timeout'],
    cause: unknown,
  ): ApiError {
    return new ApiError({ status: 0, code, message: '', cause });
  }

  get isTransport(): boolean {
    return this.status === 0;
  }

  is(code: string): boolean {
    return this.code === code;
  }

  /** Premier message par champ, pour l'afficher sous le champ du formulaire (noms en snake_case, R8). */
  fieldErrors(): Record<string, string> {
    const result: Record<string, string> = {};
    for (const detail of this.details) {
      if (detail.field && detail.message && !(detail.field in result))
        result[detail.field] = detail.message;
    }
    return result;
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** Lit le code d'erreur d'une réponse sans consommer l'original (on lit une copie). */
export async function readErrorCode(response: Response): Promise<string | null> {
  try {
    const parsed = errorBodySchema.safeParse(await response.clone().json());
    return parsed.success ? parsed.data.error.code : null;
  } catch {
    return null;
  }
}
