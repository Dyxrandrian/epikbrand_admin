import { ApiError, CLIENT_ERROR_CODES, readErrorCode } from './api-error';
import { workspaceHeaders } from '@/config/workspace';
import { getAccessToken, notifySessionExpired, refreshSession } from './auth-bridge';
import { GATEWAY_DOWN, reportReachable, reportUnreachable } from './connectivity';

const TIMEOUT_MS = 30_000;

/**
 * Routes où un 401 est une réponse normale (identifiants, lien expiré…) et non un jeton d'accès périmé :
 * on n'y tente jamais de renouvellement, ce qui évite aussi toute boucle sur /auth/refresh.
 */
const NO_REFRESH_PATH =
  /\/auth\/(login|refresh|logout|register|verify-email|resend-verification|forgot-password|reset-password|accept-invitation)\/?$/;

/**
 * Le cookie httpOnly du jeton de rafraîchissement n'est utile qu'aux routes /auth (le serveur le
 * limite d'ailleurs à ce chemin) : ailleurs, aucun cookie n'est envoyé.
 */
const COOKIE_PATH = /\/auth\//;

/** Codes 401 qui signifient « jeton d'accès à renouveler ». */
const EXPIRED_CODES: ReadonlySet<string> = new Set(['UNAUTHENTICATED', 'TOKEN_EXPIRED']);

function toTransportError(cause: unknown): ApiError {
  const timedOut = cause instanceof DOMException && cause.name === 'TimeoutError';
  return ApiError.transport(
    timedOut ? CLIENT_ERROR_CODES.timeout : CLIENT_ERROR_CODES.network,
    cause,
  );
}

async function send(request: Request, token: string | null): Promise<Response> {
  const headers = new Headers(request.headers);
  if (token) headers.set('Authorization', `Bearer ${token}`);
  for (const [name, value] of Object.entries(workspaceHeaders())) headers.set(name, value);
  if (!headers.has('Accept')) headers.set('Accept', 'application/json');
  const signal = AbortSignal.any([request.signal, AbortSignal.timeout(TIMEOUT_MS)]);
  const credentials: RequestCredentials = COOKIE_PATH.test(new URL(request.url).pathname)
    ? 'include'
    : 'omit';

  let response: Response;
  try {
    response = await fetch(new Request(request, { headers, signal, credentials }));
  } catch (cause) {
    // Annulation voulue par l'appelant (TanStack Query, démontage) : on la laisse passer telle quelle.
    if (request.signal.aborted) throw cause;
    reportUnreachable();
    throw toTransportError(cause);
  }
  // Bandeau de connexion : une réponse de l'application prouve que la liaison fonctionne.
  if (GATEWAY_DOWN.has(response.status)) reportUnreachable();
  else reportReachable();
  return response;
}

/**
 * `fetch` donné à openapi-fetch : ajoute `Authorization`, un délai maximal, normalise les pannes réseau
 * et, sur un 401 de jeton périmé, renouvelle la session une seule fois puis rejoue la requête (R6, R11).
 * Les 429 ne sont pas rejoués ici : la décision revient à TanStack Query, et jamais pour une modification (R23).
 */
export async function transport(request: Request): Promise<Response> {
  const token = getAccessToken();
  const canRefresh = token !== null && !NO_REFRESH_PATH.test(new URL(request.url).pathname);
  // Copie prise avant l'envoi : le corps d'une requête ne se lit qu'une fois.
  const replay = canRefresh ? request.clone() : null;

  const response = await send(request, token);
  if (response.status !== 401 || !replay) return response;

  const code = await readErrorCode(response);
  if (code === null || !EXPIRED_CODES.has(code)) return response;

  // Un autre appel a déjà renouvelé le jeton pendant notre requête : on rejoue directement.
  const current = getAccessToken();
  if (current !== null && current !== token) return send(replay, current);

  if (!(await refreshSession())) {
    notifySessionExpired();
    return response;
  }
  return send(replay, getAccessToken());
}
