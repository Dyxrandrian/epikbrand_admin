import { env } from '@/config/env';

const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Sous-domaine d'entreprise ouvert dans ce navigateur, ou null sur le domaine principal. */
function resolveWorkspace(hostname: string): string | null {
  const host = hostname.toLowerCase();
  const suffix = `.${env.platformDomain}`;
  if (!host.endsWith(suffix)) return null;
  const label = host.slice(0, -suffix.length);
  return SLUG.test(label) ? label : null;
}

export const currentWorkspace: string | null = resolveWorkspace(window.location.hostname);

/** En-tête envoyé à l'API : il restreint la connexion et la session à cet espace. */
export function workspaceHeaders(): Record<string, string> {
  return currentWorkspace ? { 'X-Workspace': currentWorkspace } : {};
}

/** Hôte affichable d'un espace (avec le port en développement : epikbrand.localhost:5173). */
export function workspaceHost(slug: string): string {
  const port = import.meta.env.DEV && window.location.port ? `:${window.location.port}` : '';
  return `${slug}.${env.platformDomain}${port}`;
}

export function workspaceOrigin(slug: string): string {
  return `${window.location.protocol}//${workspaceHost(slug)}`;
}

/** Adresse du domaine principal (console, connexion générique). */
export function mainOrigin(): string {
  const port = import.meta.env.DEV && window.location.port ? `:${window.location.port}` : '';
  return `${window.location.protocol}//${env.platformDomain}${port}`;
}
