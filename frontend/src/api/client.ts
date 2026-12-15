import createClient from 'openapi-fetch';
import { env } from '@/config/env';
import type { paths } from './schema';
import { transport } from './transport';

/**
 * Le client HTTP unique de l'application (R6), typé par les types générés depuis openapi.yaml (R5).
 * Toujours lire le résultat avec `unwrap`, `unwrapPage` ou `unwrapVoid` (./unwrap).
 */
export const api = createClient<paths>({ baseUrl: env.apiUrl, fetch: transport });
