import type { EntityManager } from 'typeorm';

/** 3 à 40 caractères : minuscules, chiffres et tirets, sans tiret au début ni à la fin. */
export const SLUG_PATTERN = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;

/** Sous-domaines réservés à la plateforme (jamais attribués à une entreprise). */
export const RESERVED_SLUGS = new Set([
  'www', 'app', 'api', 'admin', 'administration', 'platform', 'plateforme', 'tupleo', 'mail', 'email',
  'smtp', 'imap', 'pop', 'ftp', 'cdn', 'static', 'assets', 'files', 'media', 'docs', 'doc', 'help',
  'aide', 'support', 'status', 'blog', 'dev', 'staging', 'preprod', 'test', 'demo', 'login',
  'auth', 'account', 'accounts', 'billing', 'dashboard', 'console', 'root', 'system', 'security',
]);

/** Identifiant proposé à partir d'un nom : « Épik Brand ! » → « epik-brand ». */
export function slugify(name: string): string {
  const base = name
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 36)
    .replace(/-+$/g, '');
  return base.length >= 3 ? base : `${base || 'entreprise'}-co`.replace(/^-/, '');
}

export type SlugProblem = 'invalid' | 'reserved' | 'taken';

export async function slugProblem(
  manager: EntityManager,
  slug: string,
  exceptCompanyId?: string,
): Promise<SlugProblem | null> {
  if (!SLUG_PATTERN.test(slug) || slug.includes('--')) return 'invalid';
  if (RESERVED_SLUGS.has(slug)) return 'reserved';
  const rows: unknown[] = await manager.query(
    `SELECT 1 FROM companies WHERE slug = $1 AND ($2::uuid IS NULL OR id <> $2::uuid) LIMIT 1`,
    [slug, exceptCompanyId ?? null],
  );
  return rows.length ? 'taken' : null;
}

/** Premier identifiant libre à partir d'un nom (inscription publique, si elle est ouverte). */
export async function freeSlug(manager: EntityManager, name: string): Promise<string> {
  const base = slugify(name);
  let slug = RESERVED_SLUGS.has(base) ? `${base}-co` : base;
  for (let n = 2; await slugProblem(manager, slug); n++) slug = `${base}-${n}`;
  return slug;
}
