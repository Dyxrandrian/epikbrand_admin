import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ImportDrafts1796600000000 implements MigrationInterface {
  name = 'ImportDrafts1796600000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "import_drafts" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "company_id" uuid NOT NULL,
      "user_id" uuid NOT NULL,
      "type" character varying(20) NOT NULL,
      "source" character varying(40) NOT NULL,
      "file_name" character varying(255) NOT NULL,
      "file_hash" character(64) NOT NULL,
      "status" character varying(12) NOT NULL DEFAULT 'previewed',
      "config" jsonb NOT NULL DEFAULT '{}',
      "rows" jsonb NOT NULL,
      "counts" jsonb NOT NULL,
      "result" jsonb,
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "expires_at" TIMESTAMP WITH TIME ZONE NOT NULL,
      "committed_at" TIMESTAMP WITH TIME ZONE,
      CONSTRAINT "PK_import_drafts" PRIMARY KEY ("id"),
      CONSTRAINT "chk_import_type" CHECK ("type" IN ('clients', 'projects', 'tasks', 'expenses', 'users')),
      CONSTRAINT "chk_import_status" CHECK ("status" IN ('previewed', 'committed')),
      CONSTRAINT "chk_import_committed" CHECK ("status" <> 'committed' OR "committed_at" IS NOT NULL),
      CONSTRAINT "FK_import_drafts_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_import_drafts_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
    await q.query(`CREATE INDEX "idx_import_drafts_user" ON "import_drafts" ("company_id", "user_id", "created_at" DESC)`);
    await q.query(`CREATE INDEX "idx_import_drafts_expires" ON "import_drafts" ("expires_at")`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "public"."idx_import_drafts_expires"`);
    await q.query(`DROP INDEX "public"."idx_import_drafts_user"`);
    await q.query(`DROP TABLE "import_drafts"`);
  }
}