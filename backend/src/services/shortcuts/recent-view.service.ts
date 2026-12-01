import { Injectable, Logger } from '@nestjs/common';
import type { RecentEntityType, ShortcutEntityType } from '../../enums/shortcut.enums.js';
import { RECENT_ENTITY_TYPES } from '../../enums/shortcut.enums.js';
import { RecentViewRepository } from '../../repository/recent-view.repository.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { EntityResolverService, refKey } from './entity-resolver.service.js';

const DISPLAYED = 20;
/** Les créations et modifications visibles dans « mes modifications récentes ». */
const EDITABLE_TYPES: readonly RecentEntityType[] = ['client', 'project', 'article', 'invoice'];

const isRecentType = (value: string): value is RecentEntityType =>
  (RECENT_ENTITY_TYPES as readonly string[]).includes(value);

@Injectable()
export class RecentViewService {
  private readonly logger = new Logger(RecentViewService.name);

  constructor(
    private readonly recents: RecentViewRepository,
    private readonly resolver: EntityResolverService,
  ) {}

  /** Appelé par l'intercepteur après une lecture réussie. Ne bloque jamais la requête. */
  track(userId: string, type: RecentEntityType, entityId: string): void {
    void this.recents.touch(userId, type, entityId).catch((error: unknown) => {
      this.logger.warn(`Enregistrement d'une consultation impossible : ${(error as Error).message}`);
    });
  }

  async views(viewer: AuthenticatedUser, limit = DISPLAYED) {
    const rows = await this.recents.list(viewer.id, 40);
    const resolved = await this.resolver.resolve(
      viewer,
      rows.map((row) => ({ type: row.entityType, id: row.entityId })),
    );
    return rows
      .flatMap((row) => {
        const entity = resolved.get(refKey(row.entityType, row.entityId));
        return entity ? [{ ...this.item(entity), viewed_at: row.viewedAt }] : [];
      })
      .slice(0, Math.min(limit, DISPLAYED));
  }

  /** « Mes modifications récentes » : créations et modifications auditées, sur 90 jours. */
  async edits(viewer: AuthenticatedUser, limit = DISPLAYED) {
    const rows = await this.recents.edits(viewer.companyId, viewer.id, EDITABLE_TYPES, 40);
    const resolved = await this.resolver.resolve(
      viewer,
      rows.map((row) => ({ type: row.entityType, id: row.entityId })),
    );
    return rows
      .flatMap((row) => {
        const entity = resolved.get(refKey(row.entityType, row.entityId));
        return entity
          ? [{ ...this.item(entity), action: row.action, edited_at: row.editedAt }]
          : [];
      })
      .slice(0, Math.min(limit, DISPLAYED));
  }

  /** « Reprendre là où j'en étais » : les 5 objets les plus récemment consultés ou modifiés. */
  async resume(viewer: AuthenticatedUser) {
    const [views, edits] = await Promise.all([this.views(viewer), this.edits(viewer)]);

    const latest = new Map<string, ReturnType<RecentViewService['item']> & { at: Date; source: 'viewed' | 'edited' }>();
    for (const view of views) {
      latest.set(refKey(view.entity_type, view.entity_id), { ...this.pick(view), at: view.viewed_at, source: 'viewed' });
    }
    for (const edit of edits) {
      const key = refKey(edit.entity_type, edit.entity_id);
      const existing = latest.get(key);
      if (!existing || existing.at < edit.edited_at) {
        latest.set(key, { ...this.pick(edit), at: edit.edited_at, source: 'edited' });
      }
    }
    return [...latest.values()]
      .sort((a, b) => b.at.getTime() - a.at.getTime())
      .slice(0, 5)
      .map(({ at, ...rest }) => ({ ...rest, last_activity_at: at }));
  }

  clear(viewer: AuthenticatedUser): Promise<void> {
    return this.recents.clear(viewer.id);
  }

  private item(entity: { type: ShortcutEntityType; id: string; title: string; subtitle: string | null; link: string }) {
    return {
      entity_type: entity.type,
      entity_id: entity.id,
      title: entity.title,
      subtitle: entity.subtitle,
      link: entity.link,
    };
  }

  private pick(value: ReturnType<RecentViewService['item']>) {
    return this.item({
      type: value.entity_type,
      id: value.entity_id,
      title: value.title,
      subtitle: value.subtitle,
      link: value.link,
    });
  }
}

export { isRecentType };