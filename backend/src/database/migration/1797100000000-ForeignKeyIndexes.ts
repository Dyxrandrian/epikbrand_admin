import type { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Index des clés étrangères les plus sollicitées, absents jusqu'ici (revue du backend) :
 * - users.company_id : listes et compteurs d'utilisateurs d'une entreprise ;
 * - refresh_tokens.user_id : sessions ouvertes, « se déconnecter partout », changement de mot de passe ;
 * - user_tokens.user_id : invalidation des liens précédents (invitation, réinitialisation, e-mail).
 * Sans eux, ces requêtes parcourent toute la table, toutes entreprises confondues.
 */
export class ForeignKeyIndexes1797100000000 implements MigrationInterface {
  name = 'ForeignKeyIndexes1797100000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_users_company" ON "users" ("company_id", "is_active")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_refresh_tokens_user" ON "refresh_tokens" ("user_id") WHERE "revoked_at" IS NULL`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "idx_user_tokens_user" ON "user_tokens" ("user_id", "purpose")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_user_tokens_user"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_refresh_tokens_user"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "idx_users_company"`);
  }
}
