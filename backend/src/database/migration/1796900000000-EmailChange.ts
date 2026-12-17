import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Changement d'adresse e-mail par la personne elle-même : la nouvelle adresse attend la
 * confirmation (lien envoyé à cette adresse) dans users.pending_email.
 */
export class EmailChange1796900000000 implements MigrationInterface {
  name = 'EmailChange1796900000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TYPE "public"."user_token_purpose" ADD VALUE IF NOT EXISTS 'email_change'`);
    await q.query(`ALTER TABLE "users" ADD "pending_email" character varying(254)`);
    await q.query(`ALTER TABLE "users" ADD "pending_email_requested_at" TIMESTAMP WITH TIME ZONE`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`ALTER TABLE "users" DROP COLUMN "pending_email_requested_at"`);
    await q.query(`ALTER TABLE "users" DROP COLUMN "pending_email"`);
    // Une valeur d'enum PostgreSQL ne se retire pas ; les jetons restants sont supprimés.
    await q.query(`DELETE FROM "user_tokens" WHERE "purpose" = 'email_change'`);
  }
}
