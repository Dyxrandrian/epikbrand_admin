/**
 * Adresse de l'API pour la page ouverte. Si l'API est servie par le domaine de la plateforme
 * (proxy de Vite en développement, relais Cloudflare en ligne), on l'appelle sur l'origine de la
 * page : chaque espace (epikbrand.<domaine>) garde son propre cookie de session, sans CORS.
 * Sinon (API sur son propre domaine), l'adresse configurée est utilisée telle quelle.
 */
export function resolveApiUrl(
  configured: string,
  page: { origin: string; hostname: string },
  options: { dev: boolean; platformDomain: string },
): string {
  const url = new URL(configured);
  const path = url.pathname.replace(/\/+$/, '');
  const { platformDomain } = options;
  const relayed =
    url.hostname === platformDomain &&
    (page.hostname === platformDomain || page.hostname.endsWith(`.${platformDomain}`));
  return options.dev || relayed ? page.origin + path : url.origin + path;
}
