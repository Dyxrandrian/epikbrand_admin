import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Super-administrateur de la plateforme Tupleo et cycle de vie des entreprises.
 * - users.is_platform_admin : attribué seulement par script (jamais par l'API).
 * - companies.slug : identifiant d'URL unique, futur sous-domaine (<slug>.tupleo.app).
 * - companies.status : une entreprise suspendue ne peut plus se connecter.
 */
export class PlatformAdmin1796800000000 implements MigrationInterface {
  name = 'PlatformAdmin1796800000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" ADD "is_platform_admin" boolean NOT NULL DEFAULT false`);
    await q.query(`ALTER TABLE "companies" ADD "slug" character varying(40)`);
    await q.query(`ALTER TABLE "companies" ADD "status" character varying(10) NOT NULL DEFAULT 'active'`);
    await q.query(`ALTER TABLE "companies" ADD "suspended_at" TIMESTAMP WITH TIME ZONE`);

    // Entreprises existantes : identifiant tiré du nom (sans accents), dédoublonné par un suffixe.
    const rows: { id: string; name: string }[] = await q.query(
      `SELECT id, name FROM "companies" ORDER BY created_at, id`,
    );
    const taken = new Set<string>();
    for (const row of rows) {
      const base =
        row.name
          .normalize('NFD')
          .replace(/[̀-ͯ]/g, '')
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '-')
          .replace(/^-+|-+$/g, '')
          .slice(0, 36)
          .replace(/-+$/g, '') || 'entreprise';
      let slug = base.length >= 3 ? base : `${base}-co`;
      for (let n = 2; taken.has(slug); n++) slug = `${base}-${n}`;
      taken.add(slug);
      await q.query(`UPDATE "companies" SET "slug" = $1 WHERE id = $2`, [slug, row.id]);
    }

    await q.query(`ALTER TABLE "companies" ALTER COLUMN "slug" SET NOT NULL`);
    await q.query(`ALTER TABLE "companies" ADD CONSTRAINT "uq_companies_slug" UNIQUE ("slug")`);
    await q.query(
      `ALTER TABLE "companies" ADD CONSTRAINT "chk_companies_slug" CHECK ("slug" ~ '^[a-z0-9]([a-z0-9-]{1,38})[a-z0-9]$')`,
    );
    await q.query(
      `ALTER TABLE "companies" ADD CONSTRAINT "chk_companies_status" CHECK ("status" IN ('active', 'suspended'))`,
    );
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "companies" DROP CONSTRAINT "chk_companies_status"`);
    await q.query(`ALTER TABLE "companies" DROP CONSTRAINT "chk_companies_slug"`);
    await q.query(`ALTER TABLE "companies" DROP CONSTRAINT "uq_companies_slug"`);
    await q.query(`ALTER TABLE "companies" DROP COLUMN "suspended_at"`);
    await q.query(`ALTER TABLE "companies" DROP COLUMN "status"`);
    await q.query(`ALTER TABLE "companies" DROP COLUMN "slug"`);
    await q.query(`ALTER TABLE "users" DROP COLUMN "is_platform_admin"`);
  }
}
