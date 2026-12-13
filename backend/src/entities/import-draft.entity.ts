import { Entity, PrimaryGeneratedColumn, Column, ManyToOne, JoinColumn, Check, Index } from 'typeorm';
import type { Company } from './company.entity.js';
import type { User } from './user.entity.js';

@Check('chk_import_type', `"type" IN ('clients', 'projects', 'tasks', 'expenses', 'users')`)
@Check('chk_import_status', `"status" IN ('previewed', 'committed')`)
@Check('chk_import_committed', `"status" <> 'committed' OR "committed_at" IS NOT NULL`)
@Index('idx_import_drafts_user', { synchronize: false })
@Index('idx_import_drafts_expires', { synchronize: false })
@Entity('import_drafts')
export class ImportDraft {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 20 })
  type: string;

  /** csv, ou l'identifiant du préréglage détecté (notion-crm…) */
  @Column({ type: 'varchar', length: 40 })
  source: string;

  @Column({ name: 'file_name', type: 'varchar', length: 255 })
  fileName: string;

  /** Empreinte du fichier analysé (le fichier lui-même n'est pas conservé) */
  @Column({ name: 'file_hash', type: 'char', length: 64 })
  fileHash: string;

  @Column({ type: 'varchar', length: 12, default: 'previewed' })
  status: 'previewed' | 'committed';

  /** Options, mapping et préréglage utilisés */
  @Column({ type: 'jsonb', default: () => "'{}'" })
  config: Record<string, unknown>;

  /** Lignes analysées, prêtes à être appliquées */
  @Column({ type: 'jsonb' })
  rows: unknown[];

  @Column({ type: 'jsonb' })
  counts: Record<string, number>;

  @Column({ type: 'jsonb', nullable: true })
  result: Record<string, unknown> | null;

  @Column({ name: 'created_at', type: 'timestamptz', default: () => 'now()' })
  createdAt: Date;

  @Column({ name: 'expires_at', type: 'timestamptz' })
  expiresAt: Date;

  @Column({ name: 'committed_at', type: 'timestamptz', nullable: true })
  committedAt: Date | null;

  @ManyToOne('Company', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @ManyToOne('User', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}