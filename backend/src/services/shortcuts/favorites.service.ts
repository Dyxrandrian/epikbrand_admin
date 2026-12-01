import { Injectable } from '@nestjs/common';
import type { FavoriteCheckQueryDto, FavoriteRefDto, ReorderFavoritesDto } from '../../dto/shortcuts/favorites.dto.js';
import { SHORTCUT_ENTITY_TYPES } from '../../enums/shortcut.enums.js';
import type { ShortcutEntityType } from '../../enums/shortcut.enums.js';
import {
  BusinessRuleException,
  ErrorCode,
  InvalidReferenceException,
  ValidationFailedException,
} from '../../exceptions/index.js';
import { FavoriteRepository } from '../../repository/favorite.repository.js';
import type { FavoriteRow } from '../../repository/favorite.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { DASHBOARD_ENTRIES } from './dashboard-catalog.js';
import { EntityResolverService, refKey } from './entity-resolver.service.js';
import type { ResolvedEntity } from './entity-resolver.service.js';

const MAX_FAVORITES = 100;

const GROUP_LABELS: Record<ShortcutEntityType, string> = {
  dashboard: 'Tableaux de bord',
  project: 'Projets',
  client: 'Clients',
  task: 'Tâches',
  article: 'Articles',
  invoice: 'Factures et devis',
};

@Injectable()
export class FavoritesService {
  constructor(
    private readonly favorites: FavoriteRepository,
    private readonly resolver: EntityResolverService,
  ) {}

  private toItem(row: FavoriteRow, entity: ResolvedEntity) {
    return {
      entity_type: entity.type,
      entity_id: entity.id,
      title: entity.title,
      subtitle: entity.subtitle,
      link: entity.link,
      position: row.position,
      created_at: row.createdAt,
    };
  }

  /** Favoris avec titre et lien, groupés par type. Les objets archivés ou devenus invisibles sont masqués. */
  async list(viewer: AuthenticatedUser) {
    const rows = await this.favorites.list(viewer.id);
    const resolved = await this.resolver.resolve(
      viewer,
      rows.map((row) => ({ type: row.entityType, id: row.entityId })),
    );

    const items = rows.flatMap((row) => {
      const entity = resolved.get(refKey(row.entityType, row.entityId));
      return entity ? [this.toItem(row, entity)] : [];
    });
    return {
      total: items.length,
      items,
      groups: SHORTCUT_ENTITY_TYPES.map((type) => ({
        type,
        label: GROUP_LABELS[type],
        items: items.filter((item) => item.entity_type === type),
      })).filter((group) => group.items.length > 0),
    };
  }

  /** Idempotent. L'objet doit exister et être visible par l'utilisateur (sinon 422 sur entity_id). */
  async add(viewer: AuthenticatedUser, dto: FavoriteRefDto) {
    const resolved = await this.resolver.resolve(viewer, [{ type: dto.entity_type, id: dto.entity_id }]);
    const entity = resolved.get(refKey(dto.entity_type, dto.entity_id));
    if (!entity) throw new InvalidReferenceException('entity_id', 'Objet');

    const already = (await this.favorites.existing(viewer.id, dto.entity_type, [dto.entity_id])).length > 0;
    if (!already && (await this.favorites.count(viewer.id)) >= MAX_FAVORITES) {
      throw new BusinessRuleException(
        `Vous ne pouvez pas avoir plus de ${MAX_FAVORITES} favoris.`,
        ErrorCode.FAVORITES_LIMIT,
      );
    }
    await this.favorites.add(viewer.id, dto.entity_type, dto.entity_id);

    const rows = await this.favorites.list(viewer.id);
    const row = rows.find((r) => r.entityType === dto.entity_type && r.entityId === dto.entity_id);
    return this.toItem(row as FavoriteRow, entity);
  }

  /** Idempotent : retirer un favori absent ne fait rien. */
  remove(viewer: AuthenticatedUser, type: ShortcutEntityType, id: string): Promise<void> {
    return this.favorites.remove(viewer.id, type, id);
  }

  async reorder(viewer: AuthenticatedUser, dto: ReorderFavoritesDto) {
    const current = await this.favorites.list(viewer.id);
    const known = new Set(current.map((row) => refKey(row.entityType, row.entityId)));

    const seen = new Set<string>();
    const problems = dto.items.flatMap((item, index) => {
      const key = refKey(item.entity_type, item.entity_id);
      if (seen.has(key)) {
        return [{ field: `items.${index}`, reason: 'duplicate', message: 'Ce favori est cité deux fois.' }];
      }
      seen.add(key);
      return known.has(key)
        ? []
        : [{ field: `items.${index}`, reason: 'notFavorite', message: "Cet objet n'est pas dans vos favoris." }];
    });
    if (problems.length > 0) throw new ValidationFailedException(problems);

    const cited = dto.items.map((item) => ({ type: item.entity_type, id: item.entity_id }));
    const rest = current
      .filter((row) => !seen.has(refKey(row.entityType, row.entityId)))
      .map((row) => ({ type: row.entityType, id: row.entityId }));
    await this.favorites.setOrder(viewer.id, [...cited, ...rest]);
    return this.list(viewer);
  }

  /** Quels objets de cette liste sont déjà épinglés (pour afficher l'étoile). */
  async check(viewer: AuthenticatedUser, query: FavoriteCheckQueryDto) {
    return {
      entity_type: query.entity_type,
      favorites: await this.favorites.existing(viewer.id, query.entity_type, query.ids),
    };
  }

  /** Dashboards épinglables pour ce rôle, avec leur identifiant fixe. */
  async dashboards(viewer: AuthenticatedUser) {
    const managers = isManagerOrAdmin(viewer);
    const available = DASHBOARD_ENTRIES.filter((entry) => managers || !entry.managersOnly);
    const pinned = new Set(
      await this.favorites.existing(viewer.id, 'dashboard', available.map((entry) => entry.id)),
    );
    return available.map((entry) => ({
      id: entry.id,
      key: entry.key,
      title: entry.title,
      link: entry.link,
      is_favorite: pinned.has(entry.id),
    }));
  }
}