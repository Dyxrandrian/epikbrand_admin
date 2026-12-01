import { Type } from 'class-transformer';
import { IsInt, IsOptional, Max, Min } from 'class-validator';

export class RecentQueryDto {
  /** Nombre d'éléments renvoyés (20 par défaut, 20 au maximum). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit doit être un entier.' })
  @Min(1, { message: 'limit doit être au moins 1.' })
  @Max(20, { message: 'limit ne peut pas dépasser 20.' })
  limit?: number;
}