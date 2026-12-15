import { env } from '@/config/env';

/**
 * Adresse affichable d'une image publique de l'API (avatar, logo, couverture).
 * Le serveur renvoie un chemin (`/api/v1/files/public/…`) : il est résolu sur l'origine de l'API.
 */
export function mediaUrl(path: string | null | undefined): string | undefined {
  if (!path) return undefined;
  try {
    return new URL(path, env.apiUrl).href;
  } catch {
    return undefined;
  }
}
