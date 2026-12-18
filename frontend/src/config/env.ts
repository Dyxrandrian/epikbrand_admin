import { z } from 'zod';
import { resolveApiUrl } from './api-url';

const schema = z.object({
  VITE_API_URL: z
    .string()
    .url('VITE_API_URL doit être une adresse complète (ex. http://localhost:3000/api/v1).'),
  /**
   * Domaine des espaces d'entreprise : <identifiant>.tupleo.app. En développement, « localhost » :
   * les navigateurs résolvent epikbrand.localhost vers la machine locale.
   */
  VITE_PLATFORM_DOMAIN: z
    .string()
    .regex(
      /^(localhost|[a-z0-9.-]+\.[a-z]{2,})$/i,
      'VITE_PLATFORM_DOMAIN doit être un nom de domaine (ex. tupleo.app).',
    )
    .default(import.meta.env.DEV ? 'localhost' : 'tupleo.app'),
  /** Page de statut publique (Instatus), ex. https://status.tupleo.app. Absente : aucun lien. */
  VITE_STATUS_PAGE_URL: z
    .union([z.literal(''), z.url('VITE_STATUS_PAGE_URL doit être une adresse complète.')])
    .optional(),
  /** Tableau de bord Instatus (incidents, maintenances), affiché dans la console du super-admin. */
  VITE_STATUS_ADMIN_URL: z
    .union([z.literal(''), z.url('VITE_STATUS_ADMIN_URL doit être une adresse complète.')])
    .optional(),
});

const parsed = schema.safeParse(import.meta.env);
if (!parsed.success) {
  const details = parsed.error.issues.map((i) => `${i.path.join('.')} : ${i.message}`).join('\n');
  throw new Error(
    `Configuration invalide. Copiez .env.example vers .env et complétez-le.\n${details}`,
  );
}

const platformDomain = parsed.data.VITE_PLATFORM_DOMAIN.toLowerCase();

export const env = Object.freeze({
  apiUrl: resolveApiUrl(parsed.data.VITE_API_URL, window.location, {
    dev: import.meta.env.DEV,
    platformDomain,
  }),
  platformDomain,
  statusPageUrl: parsed.data.VITE_STATUS_PAGE_URL || null,
  statusAdminUrl: parsed.data.VITE_STATUS_ADMIN_URL || null,
});
