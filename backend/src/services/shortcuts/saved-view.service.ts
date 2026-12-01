import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type {
  CreateSavedViewDto,
  SavedViewListQueryDto,
  UpdateSavedViewDto,
} from '../../dto/shortcuts/saved-view.dto.js';
import type { SavedView } from '../../entities/saved-view.entity.js';
import { UserRole } from '../../enums/app.enums.js';
import type { SavedViewResource } from '../../enums/shortcut.enums.js';
import {
  AccessDeniedException,
  BusinessRuleException,
  ConflictAppException,
  ErrorCode,
} from '../../exceptions/index.js';
import { toSavedView } from '../../mapper/shortcut.mapper.js';
import { SavedViewRepository } from '../../repository/saved-view.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import {
  VIEW_RESOURCES,
  describeResources,
  validateViewConfig,
} from './saved-view-config.js';

const MAX_VIEWS_PER_RESOURCE = 50;

@Injectable()
export class SavedViewService {
  constructor(
    private readonly dataSource: DataSource,
    private readonly views: SavedViewRepository,
  ) {}

  resources(viewer: AuthenticatedUser) {
    return describeResources(isManagerOrAdmin(viewer));
  }

  /** Mes vues d'abord (la vue par défaut en tête), puis celles partagées par les autres. */
  async list(viewer: AuthenticatedUser, query: SavedViewListQueryDto) {
    const rows = await this.views.listVisible(
      viewer.companyId,
      viewer.id,
      query.resource,
      isManagerOrAdmin(viewer),
    );
    return this.sorted(rows, viewer.id).map((view) => toSavedView(view, viewer.id));
  }

  /** Ma vue par défaut de chaque liste (au plus une par liste). */
  async defaults(viewer: AuthenticatedUser) {
    const rows = await this.views.listVisible(
      viewer.companyId,
      viewer.id,
      undefined,
      isManagerOrAdmin(viewer),
    );
    return rows
      .filter((view) => view.ownerId === viewer.id && view.isDefault)
      .map((view) => toSavedView(view, viewer.id));
  }

  async get(viewer: AuthenticatedUser, id: string) {
    const view = await this.views.getVisible(viewer.companyId, viewer.id, id, isManagerOrAdmin(viewer));
    return toSavedView(view, viewer.id);
  }

  async create(viewer: AuthenticatedUser, dto: CreateSavedViewDto) {
    const { companyId } = viewer;
    const managers = isManagerOrAdmin(viewer);
    this.assertResourceAllowed(dto.resource, managers);
    const config = validateViewConfig(dto.resource, dto.config);

    const id = await this.dataSource.transaction(async (manager) => {
      const repo = this.views.withManager(manager);

      if ((await repo.countOwned(companyId, viewer.id, dto.resource)) >= MAX_VIEWS_PER_RESOURCE) {
        throw new BusinessRuleException(
          `Vous ne pouvez pas avoir plus de ${MAX_VIEWS_PER_RESOURCE} vues pour cette liste.`,
          ErrorCode.SAVED_VIEW_LIMIT,
        );
      }
      await this.assertNameFree(repo, companyId, viewer.id, dto.resource, dto.name);
      if (dto.is_default) await repo.clearDefault(companyId, viewer.id, dto.resource, null);

      const created = await repo.insertView(companyId, {
        ownerId: viewer.id,
        resource: dto.resource,
        name: dto.name,
        config,
        isShared: dto.is_shared ?? false,
        isDefault: dto.is_default ?? false,
      });
      return created.id;
    });
    return this.get(viewer, id);
  }

  /** Seul le propriétaire modifie une vue (403 pour une vue partagée par un autre). */
  async update(viewer: AuthenticatedUser, id: string, dto: UpdateSavedViewDto) {
    const { companyId } = viewer;
    const managers = isManagerOrAdmin(viewer);

    await this.dataSource.transaction(async (manager) => {
      const repo = this.views.withManager(manager);
      const view = await repo.getVisible(companyId, viewer.id, id, managers);
      if (view.ownerId !== viewer.id) {
        throw new AccessDeniedException("Seul son propriétaire peut modifier cette vue : dupliquez-la pour l'adapter.");
      }

      const changes: Record<string, unknown> = {};
      if (dto.name !== undefined && dto.name !== view.name) {
        await this.assertNameFree(repo, companyId, viewer.id, view.resource, dto.name, id);
        changes.name = dto.name;
      }
      if (dto.config !== undefined) changes.config = validateViewConfig(view.resource, dto.config);
      if (dto.is_shared !== undefined) changes.isShared = dto.is_shared;
      if (dto.is_default !== undefined) {
        if (dto.is_default) await repo.clearDefault(companyId, viewer.id, view.resource, id);
        changes.isDefault = dto.is_default;
      }

      if (Object.keys(changes).length > 0) await repo.changeView(companyId, id, changes);
    });
    return this.get(viewer, id);
  }

  /** Le propriétaire, ou un admin pour une vue partagée. */
  async remove(viewer: AuthenticatedUser, id: string): Promise<void> {
    const { companyId } = viewer;
    const view = await this.views.getVisible(companyId, viewer.id, id, isManagerOrAdmin(viewer));

    const allowed = view.ownerId === viewer.id || (viewer.role === UserRole.ADMIN && view.isShared);
    if (!allowed) throw new AccessDeniedException("Vous ne pouvez pas supprimer cette vue.");
    await this.views.deleteById(companyId, id);
  }

  // ---------- Outils internes ----------

  private sorted(rows: SavedView[], viewerId: string): SavedView[] {
    const rank = (view: SavedView): number =>
      view.ownerId === viewerId ? (view.isDefault ? 0 : 1) : 2;
    return [...rows].sort(
      (a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr') || a.id.localeCompare(b.id),
    );
  }

  private assertResourceAllowed(resource: SavedViewResource, managers: boolean): void {
    if (VIEW_RESOURCES[resource].managersOnly && !managers) {
      throw new AccessDeniedException('Cette liste est réservée aux administrateurs et managers.');
    }
  }

  private async assertNameFree(
    repo: SavedViewRepository,
    companyId: string,
    ownerId: string,
    resource: SavedViewResource,
    name: string,
    excludeId?: string,
  ): Promise<void> {
    if (await repo.nameTaken(companyId, ownerId, resource, name, excludeId)) {
      throw new ConflictAppException(
        `Vous avez déjà une vue « ${name} » pour cette liste.`,
        ErrorCode.DUPLICATE_RESOURCE,
      );
    }
  }
}