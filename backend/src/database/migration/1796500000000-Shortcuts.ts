import type { MigrationInterface, QueryRunner } from 'typeorm';

export class Shortcuts1796500000000 implements MigrationInterface {
  name = 'Shortcuts1796500000000';

  public async up(q: QueryRunner): Promise<void> {
    // ---------- Favoris ----------
    await q.query(`ALTER TABLE "favorites"
      ADD CONSTRAINT "chk_favorite_type" CHECK ("entity_type" IN ('project', 'client', 'task', 'article', 'invoice', 'dashboard')),
      ADD CONSTRAINT "chk_favorite_position" CHECK ("position" >= 0)`);
    await q.query(`CREATE INDEX "idx_favorites_user_position" ON "favorites" ("user_id", "position", "created_at")`);

    // ---------- Récents ----------
    await q.query(`ALTER TABLE "recent_views" ADD CONSTRAINT "chk_recent_view_type"
      CHECK ("entity_type" IN ('project', 'client', 'task', 'article', 'invoice'))`);
    await q.query(`CREATE INDEX "idx_recent_views_user_viewed" ON "recent_views" ("user_id", "viewed_at" DESC)`);

    // ---------- Vues enregistrées ----------
    await q.query(`ALTER TABLE "saved_views"
      ADD CONSTRAINT "chk_saved_view_resource" CHECK ("resource" IN ('tasks', 'projects', 'clients', 'invoices', 'expenses', 'articles')),
      ADD CONSTRAINT "chk_saved_view_name" CHECK (btrim("name") <> ''),
      ADD CONSTRAINT "chk_saved_view_config" CHECK (jsonb_typeof("config") = 'object')`);
    await q.query(`CREATE UNIQUE INDEX "uq_saved_views_name" ON "saved_views" ("owner_id", "resource", lower("name"))`);
    await q.query(`CREATE UNIQUE INDEX "uq_saved_views_default" ON "saved_views" ("owner_id", "resource") WHERE "is_default"`);
    await q.query(`CREATE INDEX "idx_saved_views_shared" ON "saved_views" ("company_id", "resource") WHERE "is_shared"`);
    await q.query(`CREATE INDEX "idx_saved_views_owner" ON "saved_views" ("owner_id", "resource")`);

    // ---------- Raccourcis clavier ----------
    await q.query(`ALTER TABLE "user_preferences" ADD CONSTRAINT "chk_user_shortcuts_object" CHECK (jsonb_typeof("shortcuts") = 'object')`);

    // ---------- « Mes modifications récentes » : journal d'audit par utilisateur ----------
    await q.query(`CREATE INDEX "idx_audit_user_created" ON "audit_logs" ("company_id", "user_id", "created_at" DESC)`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "public"."idx_audit_user_created"`);
    await q.query(`ALTER TABLE "user_preferences" DROP CONSTRAINT "chk_user_shortcuts_object"`);
    await q.query(`DROP INDEX "public"."idx_saved_views_owner"`);
    await q.query(`DROP INDEX "public"."idx_saved_views_shared"`);
    await q.query(`DROP INDEX "public"."uq_saved_views_default"`);
    await q.query(`DROP INDEX "public"."uq_saved_views_name"`);
    await q.query(`ALTER TABLE "saved_views"
      DROP CONSTRAINT "chk_saved_view_config", DROP CONSTRAINT "chk_saved_view_name", DROP CONSTRAINT "chk_saved_view_resource"`);
    await q.query(`DROP INDEX "public"."idx_recent_views_user_viewed"`);
    await q.query(`ALTER TABLE "recent_views" DROP CONSTRAINT "chk_recent_view_type"`);
    await q.query(`DROP INDEX "public"."idx_favorites_user_position"`);
    await q.query(`ALTER TABLE "favorites" DROP CONSTRAINT "chk_favorite_position", DROP CONSTRAINT "chk_favorite_type"`);
  }
}