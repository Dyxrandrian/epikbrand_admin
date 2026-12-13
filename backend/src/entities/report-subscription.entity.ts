import { Entity, PrimaryGeneratedColumn, Column, CreateDateColumn, UpdateDateColumn, ManyToOne, JoinColumn, Check, Index, Unique } from 'typeorm';
import type { Company } from './company.entity.js';
import type { User } from './user.entity.js';

@Check('chk_report_frequency', `"frequency" IN ('weekly', 'monthly')`)
@Index('idx_report_subs_due', { synchronize: false })
@Unique('uq_report_sub_user', ['userId'])
@Entity('report_subscriptions')
export class ReportSubscription {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ name: 'company_id', type: 'uuid' })
  companyId: string;

  @Column({ name: 'user_id', type: 'uuid' })
  userId: string;

  @Column({ type: 'varchar', length: 10 })
  frequency: 'weekly' | 'monthly';

  @Column({ name: 'is_active', type: 'boolean', default: true })
  isActive: boolean;

  /** Dernière période envoyée : lundi AAAA-MM-JJ (hebdomadaire) ou AAAA-MM (mensuel) */
  @Column({ name: 'last_sent_key', type: 'varchar', length: 10, nullable: true })
  lastSentKey: string | null;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @UpdateDateColumn({ name: 'updated_at', type: 'timestamptz' })
  updatedAt: Date;

  @ManyToOne('Company', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'company_id' })
  company: Company;

  @ManyToOne('User', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}