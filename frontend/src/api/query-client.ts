import { QueryClient } from '@tanstack/react-query';
import { CLIENT_ERROR_CODES, isApiError } from './api-error';

/** Au-delà, on ne patiente pas automatiquement sur un 429 : l'utilisateur réessaiera. */
const MAX_RETRY_AFTER_SECONDS = 30;

/** Lectures seulement : on ne réessaie que ce qui a une chance d'aboutir au second essai. */
export function shouldRetryQuery(failureCount: number, error: unknown): boolean {
  if (!isApiError(error)) return false;
  if (error.code === CLIENT_ERROR_CODES.network || error.code === CLIENT_ERROR_CODES.timeout)
    return failureCount < 2;
  if (error.status === 429)
    return failureCount < 1 && (error.retryAfterSeconds ?? 0) <= MAX_RETRY_AFTER_SECONDS;
  if (error.status >= 500) return failureCount < 1;
  return false; // 4xx : réessayer donnerait la même réponse
}

export function queryRetryDelay(failureCount: number, error: unknown): number {
  if (isApiError(error) && error.retryAfterSeconds !== null) return error.retryAfterSeconds * 1000;
  return Math.min(1000 * 2 ** failureCount, 8000);
}

export function createQueryClient(): QueryClient {
  return new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: 30_000,
        gcTime: 5 * 60_000,
        retry: shouldRetryQuery,
        retryDelay: queryRetryDelay,
      },
      // Jamais de relance automatique d'une modification (R23).
      mutations: { retry: false },
    },
  });
}

export const queryClient = createQueryClient();
