import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index, Check } from 'typeorm';
import type { Company } from './company.entity.js';
import type { User } from './user.entity.js';
import type { SavedViewResource } from '../enums/shortcut.enums.js';

@Check('chk_saved_view_resource', `"resource" IN ('tasks', 'projects', 'clients', 'invoices', 'expenses', 'articles')`)
@Check('chk_saved_view_name', `btrim("name") <> ''`)
@Check('chk_saved_view_config', `jsonb_typeof("config") = 'object'`)
@Index('uq_saved_views_name', { synchronize: false })
@Index('uq_saved_views_default', { synchronize: false })
@Index('idx_saved_views_shared', { synchronize: false })
@Index('idx_saved_views_owner', { synchronize: false })
@Entity('saved_views')
export class SavedView {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'owner_id', type: 'uuid' })
  ownerId: string;

  /** tasks, invoices, expenses, ... */
  @Column({ type: 'varchar', length: 30 })
  resource: SavedViewResource;

  @Column({ type: 'varchar', length: 100 })
  name: string;

  /** Filtres, tri et colonnes sauvegardés */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  config: Record<string, unknown>;

  @Column({ name: 'is_shared', type: 'boolean', default: false })
  isShared: boolean;

  @Column({ name: 'is_default', type: 'boolean', default: false })
  isDefault: boolean;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne('Company', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @ManyToOne('User', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'owner_id' })
  owner: User;
}