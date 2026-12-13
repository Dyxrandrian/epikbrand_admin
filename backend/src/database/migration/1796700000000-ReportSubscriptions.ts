import type { MigrationInterface, QueryRunner } from 'typeorm';

export class ReportSubscriptions1796700000000 implements MigrationInterface {
  name = 'ReportSubscriptions1796700000000';

  public async up(q: QueryRunner): Promise<void> {
    await q.query(`CREATE TABLE "report_subscriptions" (
      "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
      "company_id" uuid NOT NULL,
      "user_id" uuid NOT NULL,
      "frequency" character varying(10) NOT NULL,
      "is_active" boolean NOT NULL DEFAULT true,
      "last_sent_key" character varying(10),
      "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
      CONSTRAINT "PK_report_subscriptions" PRIMARY KEY ("id"),
      CONSTRAINT "uq_report_sub_user" UNIQUE ("user_id"),
      CONSTRAINT "chk_report_frequency" CHECK ("frequency" IN ('weekly', 'monthly')),
      CONSTRAINT "FK_report_sub_company" FOREIGN KEY ("company_id") REFERENCES "companies"("id") ON DELETE CASCADE,
      CONSTRAINT "FK_report_sub_user" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE)`);
    await q.query(`CREATE INDEX "idx_report_subs_due" ON "report_subscriptions" ("company_id", "frequency") WHERE "is_active"`);
  }

  public async down(q: QueryRunner): Promise<void> {
    await q.query(`DROP INDEX "public"."idx_report_subs_due"`);
    await q.query(`DROP TABLE "report_subscriptions"`);
  }
}