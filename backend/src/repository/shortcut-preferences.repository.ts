import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { UserPreferences } from '../entities/user-preferences.entity.js';

/** Raccourcis personnalisés : colonne user_preferences.shortcuts, filtrée sur user_id (tiré du jeton). */
@Injectable()
export class ShortcutPreferencesRepository {
  constructor(@InjectRepository(UserPreferences) private readonly repo: Repository<UserPreferences>) {}

  async get(userId: string): Promise<Record<string, unknown>> {
    const rows: Array<{ shortcuts: Record<string, unknown> }> = await this.repo.manager.query(
      `SELECT shortcuts FROM user_preferences WHERE user_id = $1`,
      [userId],
    );
    return rows[0]?.shortcuts ?? {};
  }

  /** Fusionne les changements (atomique) ; crée la ligne si elle n'existe pas encore. */
  async apply(
    userId: string,
    upserts: Record<string, string>,
    removals: readonly string[],
  ): Promise<void> {
    await this.repo.manager.query(
      `INSERT INTO user_preferences (user_id, shortcuts)
       VALUES ($1, $2::jsonb)
       ON CONFLICT (user_id) DO UPDATE
         SET shortcuts = (user_preferences.shortcuts || $2::jsonb) - $3::text[],
             updated_at = now()`,
      [userId, JSON.stringify(upserts), [...removals]],
    );
  }

  async reset(userId: string): Promise<void> {
    await this.repo.manager.query(
      `UPDATE user_preferences SET shortcuts = '{}'::jsonb, updated_at = now() WHERE user_id = $1`,
      [userId],
    );
  }
}