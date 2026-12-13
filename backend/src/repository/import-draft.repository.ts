import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { ImportDraft } from '../entities/import-draft.entity.js';
import { ResourceNotFoundException } from '../exceptions/index.js';

export interface DraftRow {
  id: string;
  type: string;
  source: string;
  fileName: string;
  status: 'previewed' | 'committed';
  config: Record<string, unknown>;
  rows: unknown[] | null;
  counts: Record<string, number>;
  result: Record<string, unknown> | null;
  createdAt: Date;
  expiresAt: Date;
  committedAt: Date | null;
}

const COLUMNS = `id, type, source, file_name AS "fileName", status, config, counts, result,
  created_at AS "createdAt", expires_at AS "expiresAt", committed_at AS "committedAt"`;

@Injectable()
export class ImportDraftRepository {
  constructor(@InjectRepository(ImportDraft) private readonly repo: Repository<ImportDraft>) {}

  async insert(input: {
    companyId: string; userId: string; type: string; source: string; fileName: string; fileHash: string;
    config: unknown; rows: unknown; counts: unknown;
  }): Promise<{ id: string; expiresAt: Date }> {
    const rows: Array<{ id: string; expiresAt: Date }> = await this.repo.manager.query(
      `INSERT INTO import_drafts (company_id, user_id, type, source, file_name, file_hash, config, rows, counts, expires_at)
       VALUES ($1, $2, $3, $4, $5, $6, $7::jsonb, $8::jsonb, $9::jsonb, now() + interval '24 hours')
       RETURNING id, expires_at AS "expiresAt"`,
      [input.companyId, input.userId, input.type, input.source, input.fileName, input.fileHash,
        JSON.stringify(input.config), JSON.stringify(input.rows), JSON.stringify(input.counts)],
    );
    return rows[0];
  }

  /** 404 si le brouillon n'existe pas, est d'une autre entreprise ou d'une autre personne. */
  async find(companyId: string, userId: string, id: string, withRows: boolean): Promise<DraftRow> {
    const rows: DraftRow[] = await this.repo.manager.query(
      `SELECT ${COLUMNS}, CASE WHEN $4::boolean THEN rows END AS rows
         FROM import_drafts WHERE id = $1 AND company_id = $2 AND user_id = $3`,
      [id, companyId, userId, withRows],
    );
    if (!rows[0]) throw new ResourceNotFoundException('Import');
    return rows[0];
  }

  /** Verrou de ligne jusqu'à la fin de la transaction : deux validations ne peuvent pas s'exécuter ensemble. */
  async lock(manager: EntityManager, companyId: string, userId: string, id: string): Promise<DraftRow> {
    const rows: DraftRow[] = await manager.query(
      `SELECT ${COLUMNS}, rows FROM import_drafts
        WHERE id = $1 AND company_id = $2 AND user_id = $3 FOR UPDATE`,
      [id, companyId, userId],
    );
    if (!rows[0]) throw new ResourceNotFoundException('Import');
    return rows[0];
  }

  async markCommitted(manager: EntityManager, companyId: string, id: string, result: unknown): Promise<void> {
    await manager.query(
      `UPDATE import_drafts SET status = 'committed', committed_at = now(), result = $3::jsonb, rows = '[]'::jsonb
        WHERE id = $1 AND company_id = $2`,
      [id, companyId, JSON.stringify(result)],
    );
  }

  async remove(companyId: string, userId: string, id: string): Promise<void> {
    const rows: Array<{ n: number }> = await this.repo.manager.query(
      `WITH removed AS (
         DELETE FROM import_drafts WHERE id = $1 AND company_id = $2 AND user_id = $3 AND status = 'previewed'
         RETURNING id)
       SELECT COUNT(*)::int AS n FROM removed`,
      [id, companyId, userId],
    );
    if (rows[0].n === 0) throw new ResourceNotFoundException('Import');
  }

  /** Dernière validation d'un fichier identique : évite de réimporter deux fois le même fichier. */
  async lastCommittedWithHash(companyId: string, type: string, fileHash: string): Promise<Date | null> {
    const rows: Array<{ at: Date }> = await this.repo.manager.query(
      `SELECT committed_at AS at FROM import_drafts
        WHERE company_id = $1 AND type = $2 AND file_hash = $3 AND status = 'committed'
        ORDER BY committed_at DESC LIMIT 1`,
      [companyId, type, fileHash],
    );
    return rows[0]?.at ?? null;
  }
}