import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Favorite } from '../entities/favorite.entity.js';

export interface FavoriteRow {
  entityType: string;
  entityId: string;
  position: number;
  createdAt: Date;
}

/** Favoris : table personnelle, filtrée sur user_id (tiré du jeton), jamais sur un paramètre. */
@Injectable()
export class FavoriteRepository {
  constructor(@InjectRepository(Favorite) private readonly repo: Repository<Favorite>) {}

  list(userId: string): Promise<FavoriteRow[]> {
    return this.repo.manager.query(
      `SELECT entity_type AS "entityType", entity_id AS "entityId", position, created_at AS "createdAt"
         FROM favorites WHERE user_id = $1
        ORDER BY position ASC, created_at ASC, entity_id ASC`,
      [userId],
    );
  }

  async count(userId: string): Promise<number> {
    const rows: Array<{ n: number }> = await this.repo.manager.query(
      `SELECT COUNT(*)::int AS n FROM favorites WHERE user_id = $1`,
      [userId],
    );
    return rows[0].n;
  }

  /** Identifiants déjà épinglés parmi `ids`. */
  async existing(userId: string, type: string, ids: readonly string[]): Promise<string[]> {
    if (ids.length === 0) return [];
    const rows: Array<{ id: string }> = await this.repo.manager.query(
      `SELECT entity_id AS id FROM favorites
        WHERE user_id = $1 AND entity_type = $2 AND entity_id = ANY($3::uuid[])`,
      [userId, type, [...ids]],
    );
    return rows.map((row) => row.id);
  }

  /** Ajoute en dernière position ; sans effet si déjà épinglé. Renvoie vrai si la ligne est nouvelle. */
  async add(userId: string, type: string, id: string): Promise<boolean> {
    const rows: unknown[] = await this.repo.manager.query(
      `INSERT INTO favorites (user_id, entity_type, entity_id, position)
       SELECT $1::uuid, $2::text, $3::uuid, COALESCE(MAX(position), -1) + 1
         FROM favorites WHERE user_id = $1::uuid
       ON CONFLICT (user_id, entity_type, entity_id) DO NOTHING
       RETURNING position`,
      [userId, type, id],
    );
    return rows.length > 0;
  }

  async remove(userId: string, type: string, id: string): Promise<void> {
    await this.repo.manager.query(
      `DELETE FROM favorites WHERE user_id = $1 AND entity_type = $2 AND entity_id = $3`,
      [userId, type, id],
    );
  }

  /** Renumérote les favoris en une seule instruction (atomique). */
  async setOrder(
    userId: string,
    ordered: ReadonlyArray<{ type: string; id: string }>,
  ): Promise<void> {
    if (ordered.length === 0) return;
    await this.repo.manager.query(
      `UPDATE favorites f SET position = v.pos
         FROM unnest($2::text[], $3::uuid[], $4::int[]) AS v(t, i, pos)
        WHERE f.user_id = $1 AND f.entity_type = v.t AND f.entity_id = v.i`,
      [
        userId,
        ordered.map((entry) => entry.type),
        ordered.map((entry) => entry.id),
        ordered.map((_, index) => index),
      ],
    );
  }
}