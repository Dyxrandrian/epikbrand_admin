import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ReportSubscription } from '../entities/report-subscription.entity.js';
import type { ReportFrequency } from '../services/reports/report-period.js';

export interface SubscriptionRow {
  frequency: ReportFrequency;
  isActive: boolean;
  lastSentKey: string | null;
}

export interface Recipient {
  id: string;
  email: string;
  name: string;
}

@Injectable()
export class ReportSubscriptionRepository {
  constructor(@InjectRepository(ReportSubscription) private readonly repo: Repository<ReportSubscription>) {}

  async get(companyId: string, userId: string): Promise<SubscriptionRow | null> {
    const rows: SubscriptionRow[] = await this.repo.manager.query(
      `SELECT frequency, is_active AS "isActive", last_sent_key AS "lastSentKey"
         FROM report_subscriptions WHERE company_id = $1 AND user_id = $2`,
      [companyId, userId],
    );
    return rows[0] ?? null;
  }

  /**
   * Crée ou met à jour. `initialKey` (période en cours) n'est appliquée qu'à une nouvelle
   * fréquence ou à une réactivation : pas d'envoi immédiat d'un rapport de la période en cours.
   */
  async upsert(
    companyId: string,
    userId: string,
    frequency: ReportFrequency,
    isActive: boolean,
    initialKey: string,
  ): Promise<void> {
    await this.repo.manager.query(
      `INSERT INTO report_subscriptions (company_id, user_id, frequency, is_active, last_sent_key)
       VALUES ($1, $2, $3, $4, $5)
       ON CONFLICT (user_id) DO UPDATE
          SET frequency = EXCLUDED.frequency,
              is_active = EXCLUDED.is_active,
              last_sent_key = CASE
                WHEN report_subscriptions.frequency <> EXCLUDED.frequency
                  OR (NOT report_subscriptions.is_active AND EXCLUDED.is_active)
                THEN EXCLUDED.last_sent_key
                ELSE report_subscriptions.last_sent_key END,
              updated_at = now()
        WHERE report_subscriptions.company_id = $1`,
      [companyId, userId, frequency, isActive, initialKey],
    );
  }

  async remove(companyId: string, userId: string): Promise<void> {
    await this.repo.manager.query(
      `DELETE FROM report_subscriptions WHERE company_id = $1 AND user_id = $2`,
      [companyId, userId],
    );
  }

  /** Abonnés actifs, dont le compte et le rôle sont encore valides, pas encore servis pour cette période. */
  due(companyId: string, frequency: ReportFrequency, key: string): Promise<Recipient[]> {
    return this.repo.manager.query(
      `SELECT rs.id, u.email::text AS email, u.name
         FROM report_subscriptions rs
         JOIN users u ON u.id = rs.user_id AND u.company_id = rs.company_id
        WHERE rs.company_id = $1 AND rs.is_active = true AND rs.frequency = $2
          AND rs.last_sent_key IS DISTINCT FROM $3
          AND u.is_active = true AND u.is_verified = true
          AND u.role IN ('admin', 'manager')
        ORDER BY rs.id`,
      [companyId, frequency, key],
    );
  }

  async markSent(companyId: string, id: string, key: string): Promise<void> {
    await this.repo.manager.query(
      `UPDATE report_subscriptions SET last_sent_key = $3, updated_at = now()
        WHERE id = $1 AND company_id = $2`,
      [id, companyId, key],
    );
  }

  /** Nom et adresse de l'utilisateur connecté (pour l'envoi d'essai). */
  async contactOf(companyId: string, userId: string): Promise<{ email: string; name: string } | null> {
    const rows: Array<{ email: string; name: string }> = await this.repo.manager.query(
      `SELECT email::text AS email, name FROM users WHERE company_id = $1 AND id = $2 AND is_active = true`,
      [companyId, userId],
    );
    return rows[0] ?? null;
  }
}