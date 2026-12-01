import { Entity, PrimaryColumn, Column, CreateDateColumn, ManyToOne, JoinColumn, Index, Check } from 'typeorm';
import type { User } from './user.entity.js';

@Check('chk_favorite_type', `"entity_type" IN ('project', 'client', 'task', 'article', 'invoice', 'dashboard')`)
@Check('chk_favorite_position', '"position" >= 0')
@Index('idx_favorites_user_position', { synchronize: false })
@Entity('favorites')
export class Favorite {
  @PrimaryColumn({ name: 'user_id', type: 'uuid' })
  userId: string;

  @PrimaryColumn({ name: 'entity_type', type: 'varchar', length: 30 })
  entityType: string;

  @PrimaryColumn({ name: 'entity_id', type: 'uuid' })
  entityId: string;

  @Column({ type: 'int', default: 0 })
  position: number;

  @CreateDateColumn({ name: 'created_at', type: 'timestamptz' })
  createdAt: Date;

  @ManyToOne('User', { nullable: false, onDelete: 'CASCADE' })
  @JoinColumn({ name: 'user_id' })
  user: User;
}