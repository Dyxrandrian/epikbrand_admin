import { Entity, PrimaryColumn, Column, ManyToOne, JoinColumn, Index, Check } from 'typeorm';
import type { User } from './user.entity.js';

@Check('chk_recent_view_type', `"entity_type" IN ('project', 'client', 'task', 'article', 'invoice')`)
@Index('idx_recent_views_user_viewed', { synchronize: false })
@Entity('recent_views')
export class RecentView {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'entity_type', type: 'varchar', length: 30 })
  entityType: string;

  @PrimaryColumn({ name: 'entity_id', type: 'uuid' })
  entityId: string;

  @Column({ name: 'viewed_at', type: 'timestamptz', default: () => 'CURRENT_TIMESTAMP' })
  viewedAt: Date;

  @ManyToOne('User', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}