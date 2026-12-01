import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RecentView } from '../entities/recent-view.entity.js';

export interface RecentViewRow {
  entityType: string;
  entityId: string;
  viewedAt: Date;
}

export interface RecentEditRow {
  entityType: string;
  entityId: string;
  action: string;
  editedAt: Date;
}

/** On conserve plus que ce qui s'affiche : certains objets peuvent devenir invisibles. */
const KEEP = 40;
const EDIT_WINDOW_DAYS = 90;

@Injectable()
export class RecentViewRepository {
  constructor(@InjectRepository(RecentView) private readonly repo: Repository<RecentView>) {}

  /** Enregistre (ou rafraîchit) une consultation, puis ne garde que les plus récentes. */
  async touch(userId: string, type: string, id: string): Promise<void> {
    const rows: Array<{ inserted: boolean }> = await this.repo.manager.query(
      `INSERT INTO recent_views (user_id, entity_type, entity_id, viewed_at)
       VALUES ($1, $2, $3, now())
       ON CONFLICT (user_id, entity_type, entity_id) DO UPDATE SET viewed_at = now()
       RETURNING (xmax = 0) AS inserted`,
      [userId, type, id],
    );
    if (!rows[0]?.inserted) return; // simple rafraîchissement : rien à élaguer

    await this.repo.manager.query(
      `DELETE FROM recent_views rv
        USING (SELECT entity_type, entity_id FROM recent_views
                WHERE user_id = $1 ORDER BY viewed_at DESC OFFSET $2) old
        WHERE rv.user_id = $1 AND rv.entity_type = old.entity_type AND rv.entity_id = old.entity_id`,
      [userId, KEEP],
    );
  }

  list(userId: string, limit: number): Promise<RecentViewRow[]> {
    return this.repo.manager.query(
      `SELECT entity_type AS "entityType", entity_id AS "entityId", viewed_at AS "viewedAt"
         FROM recent_views WHERE user_id = $1 ORDER BY viewed_at DESC LIMIT $2`,
      [userId, limit],
    );
  }

  async clear(userId: string): Promise<void> {
    await this.repo.manager.query(`DELETE FROM recent_views WHERE user_id = $1`, [userId]);
  }

  /** Dernière création ou modification de chaque objet audité par cette personne. */
  edits(companyId: string, userId: string, types: readonly string[], limit: number): Promise<RecentEditRow[]> {
    return this.repo.manager.query(
      `SELECT x.entity_type AS "entityType", x.entity_id AS "entityId", x.action, x.created_at AS "editedAt"
         FROM (SELECT DISTINCT ON (entity_type, entity_id) entity_type, entity_id, action, created_at
                 FROM audit_logs
                WHERE company_id = $1 AND user_id = $2
                  AND action IN ('create', 'update')
                  AND entity_type = ANY($3::text[])
                  AND entity_id IS NOT NULL
                  AND created_at > now() - ($4::int * interval '1 day')
                ORDER BY entity_type, entity_id, created_at DESC) x
        ORDER BY x.created_at DESC
        LIMIT $5`,
      [companyId, userId, [...types], EDIT_WINDOW_DAYS, limit],
    );
  }
}