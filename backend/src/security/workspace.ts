import type { IncomingHttpHeaders } from 'node:http';

/**
 * Espace de travail visé par le navigateur : l'application ouverte sur `<slug>.tupleo.app`
 * l'annonce dans cet en-tête. Absent sur le domaine principal (console, connexion générique).
 * Il ne donne aucun droit : il ne fait que restreindre ce que les identifiants permettent.
 */
export const WORKSPACE_HEADER = 'x-workspace';

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

export function workspaceFrom(headers: IncomingHttpHeaders): string | null {
  const raw = headers[WORKSPACE_HEADER];
  const value = (Array.isArray(raw) ? raw[0] : raw)?.trim().toLowerCase();
  return value && SLUG.test(value) ? value : null;
}

/** Adresse de l'application d'un espace : FRONTEND_URL avec le sous-domaine en tête. */
export function workspaceUrl(frontendUrl: string, slug: string | null | undefined): string {
  const base = frontendUrl.replace(/\/+$/, '');
  if (!slug) return base;
  try {
    const url = new URL(base);
    url.hostname = `${slug}.${url.hostname}`;
    return url.href.replace(/\/+$/, '');
  } catch {
    return base;
  }
}
