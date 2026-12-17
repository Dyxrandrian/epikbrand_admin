import { setupServer } from 'msw/node';
import { apiError, mock } from './mock';

/**
 * Réponses par défaut, vraies pour la plupart des écrans : pas de session ouverte.
 * Chaque test ajoute les siennes avec `server.use(mock(...))`.
 */
export const defaultHandlers = [
  mock('post', '/auth/refresh', 401, apiError('UNAUTHENTICATED', 'Session absente.')),
  mock('get', '/health', 200, { data: { status: 'ok' } }),
];

export const server = setupServer(...defaultHandlers);
