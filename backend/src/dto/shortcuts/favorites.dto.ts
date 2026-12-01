import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsIn, IsUUID, ValidateNested } from 'class-validator';
import { SHORTCUT_ENTITY_TYPES } from '../../enums/shortcut.enums.js';
import type { ShortcutEntityType } from '../../enums/shortcut.enums.js';
import { splitCsv } from '../transforms.js';

const TYPE_MESSAGE = `entity_type doit être l'un de : ${SHORTCUT_ENTITY_TYPES.join(', ')}.`;

export class FavoriteRefDto {
  @IsIn([...SHORTCUT_ENTITY_TYPES], { message: TYPE_MESSAGE })
  entity_type: ShortcutEntityType;

  @IsUUID('all', { message: 'entity_id doit être un UUID valide.' })
  entity_id: string;
}

export class ReorderFavoritesDto {
  /** Nouvel ordre ; les favoris non cités gardent leur ordre, après ceux-ci. */
  @IsArray({ message: 'items doit être une liste.' })
  @ArrayMinSize(1, { message: 'items doit contenir au moins un favori.' })
  @ArrayMaxSize(100, { message: 'items ne peut pas contenir plus de 100 favoris.' })
  @ValidateNested({ each: true })
  @Type(() => FavoriteRefDto)
  items: FavoriteRefDto[];
}

export class FavoriteCheckQueryDto {
  @IsIn([...SHORTCUT_ENTITY_TYPES], { message: TYPE_MESSAGE })
  entity_type: ShortcutEntityType;

  /** Exemple : ids=<uuid>,<uuid> (100 au plus). */
  @Transform(splitCsv)
  @IsArray({ message: 'ids doit être une liste séparée par des virgules.' })
  @ArrayMaxSize(100, { message: 'ids ne peut pas contenir plus de 100 éléments.' })
  @IsUUID('all', { each: true, message: 'ids doit contenir des UUID valides.' })
  ids: string[];
}