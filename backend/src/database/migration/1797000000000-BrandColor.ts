import type { MigrationInterface, QueryRunner } from 'typeorm';

/** Marque blanche : couleur principale de l'espace (le nom et le logo existent déjà). */
export class BrandColor1797000000000 implements MigrationInterface {
  name = 'BrandColor1797000000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" ADD "brand_color" character varying(7)`);
    await queryRunner.query(
      `ALTER TABLE "companies" ADD CONSTRAINT "CHK_companies_brand_color" CHECK ("brand_color" ~ '^#[0-9a-f]{6}$')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "companies" DROP CONSTRAINT "CHK_companies_brand_color"`);
    await queryRunner.query(`ALTER TABLE "companies" DROP COLUMN "brand_color"`);
  }
}
