import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { SortOrder } from '../dto/index.js';
import { SavedView } from '../entities/saved-view.entity.js';
import type { SavedViewResource } from '../enums/shortcut.enums.js';
import { ResourceNotFoundException } from '../exceptions/index.js';
import { MANAGER_ONLY_RESOURCES } from '../services/shortcuts/saved-view-config.js';
import { TenantRepository } from './tenant.repository.js';
import type { UpdateChanges } from './tenant.repository.js';

@Injectable()
export class SavedViewRepository extends TenantRepository<SavedView> {
  protected readonly alias = 'sv';
  protected readonly label = 'Vue enregistrée';
  protected readonly sortableFields = { name: 'name', created_at: 'createdAt' };
  protected readonly defaultSort: SortOrder = { name: 'ASC' };

  constructor(@InjectRepository(SavedView) repo: Repository<SavedView>) {
    super(repo);
  }

  /** Mes vues et celles que mes collègues ont partagées (celles des listes réservées exclues pour un collaborateur). */
  listVisible(
    companyId: string,
    viewerId: string,
    resource: SavedViewResource | undefined,
    managers: boolean,
  ): Promise<SavedView[]> {
    const qb = this.visible(companyId, viewerId, managers);
    if (resource) qb.andWhere('sv.resource = :svResource', { svResource: resource });
    return qb.orderBy('sv.name', 'ASC').addOrderBy('sv.id', 'ASC').limit(500).getMany();
  }

  /** 404 si la vue n'existe pas, est d'une autre entreprise, privée à quelqu'un d'autre ou d'une liste interdite. */
  async getVisible(
    companyId: string,
    viewerId: string,
    id: string,
    managers: boolean,
  ): Promise<SavedView> {
    const view = await this.visible(companyId, viewerId, managers)
      .andWhere('sv.id = :svId', { svId: id })
      .getOne();
    if (!view) throw new ResourceNotFoundException(this.label);
    return view;
  }

  countOwned(companyId: string, ownerId: string, resource: SavedViewResource): Promise<number> {
    return this.scoped(companyId)
      .andWhere('sv.ownerId = :svOwner', { svOwner: ownerId })
      .andWhere('sv.resource = :svResource', { svResource: resource })
      .getCount();
  }

  /** Nom déjà pris par une de MES vues de cette liste (casse ignorée). */
  nameTaken(
    companyId: string,
    ownerId: string,
    resource: SavedViewResource,
    name: string,
    excludeId?: string,
  ): Promise<boolean> {
    const qb = this.scoped(companyId)
      .andWhere('sv.ownerId = :svOwner', { svOwner: ownerId })
      .andWhere('sv.resource = :svResource', { svResource: resource })
      .andWhere('lower("sv"."name") = lower(CAST(:svName AS text))', { svName: name });
    if (excludeId) qb.andWhere('sv.id <> :svExclude', { svExclude: excludeId });
    return qb.getExists();
  }

  /** Retire le statut « par défaut » de mes autres vues de cette liste. */
  async clearDefault(
    companyId: string,
    ownerId: string,
    resource: SavedViewResource,
    exceptId: string | null,
  ): Promise<void> {
    await this.repo.manager.query(
      `UPDATE saved_views SET is_default = false
        WHERE company_id = $1 AND owner_id = $2 AND resource = $3 AND is_default = true
          AND ($4::uuid IS NULL OR id <> $4::uuid)`,
      [this.requireCompanyId(companyId), ownerId, resource, exceptId],
    );
  }

  insertView(companyId: string, data: Record<string, unknown>): Promise<SavedView> {
    return this.createOne(companyId, data as never);
  }

  changeView(companyId: string, id: string, changes: Record<string, unknown>): Promise<SavedView> {
    return this.updateById(companyId, id, changes as unknown as UpdateChanges<SavedView>);
  }

  private visible(companyId: string, viewerId: string, managers: boolean) {
    const qb = this.scoped(companyId)
      .leftJoin('sv.owner', 'inc_owner')
      .addSelect(['inc_owner.id', 'inc_owner.name'])
      .andWhere('(sv.ownerId = :svViewer OR sv.isShared = true)', { svViewer: viewerId });
    if (!managers) {
      qb.andWhere('sv.resource NOT IN (:...svManagerOnly)', { svManagerOnly: [...MANAGER_ONLY_RESOURCES] });
    }
    return qb;
  }
}