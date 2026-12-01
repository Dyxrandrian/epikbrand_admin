import { Transform } from 'class-transformer';
import {
  IsBoolean, IsIn, IsNotEmpty, IsObject, IsOptional, IsString, MaxLength, ValidateIf,
} from 'class-validator';
import { SAVED_VIEW_RESOURCES } from '../../enums/shortcut.enums.js';
import type { SavedViewResource } from '../../enums/shortcut.enums.js';
import { normalizeName } from '../transforms.js';

const RESOURCE_MESSAGE = `resource doit être l'une de : ${SAVED_VIEW_RESOURCES.join(', ')}.`;

export class CreateSavedViewDto {
  @IsIn([...SAVED_VIEW_RESOURCES], { message: RESOURCE_MESSAGE })
  resource: SavedViewResource;

  @Transform(normalizeName)
  @IsString({ message: 'Le nom doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(100, { message: 'Le nom ne peut pas dépasser 100 caractères.' })
  name: string;

  /** { filters, sort, columns, per_page } : validé selon la liste (voir GET /saved-views/resources). */
  @IsObject({ message: 'config doit être un objet.' })
  config: Record<string, unknown>;

  @IsOptional()
  @IsBoolean({ message: 'is_shared doit valoir true ou false.' })
  is_shared?: boolean;

  @IsOptional()
  @IsBoolean({ message: 'is_default doit valoir true ou false.' })
  is_default?: boolean;
}

/** La liste d'une vue ne change pas : créez-en une autre. */
export class UpdateSavedViewDto {
  @ValidateIf((o: UpdateSavedViewDto) => o.name !== undefined)
  @Transform(normalizeName)
  @IsString({ message: 'Le nom doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom ne peut pas être vide.' })
  @MaxLength(100, { message: 'Le nom ne peut pas dépasser 100 caractères.' })
  name?: string;

  @ValidateIf((o: UpdateSavedViewDto) => o.config !== undefined)
  @IsObject({ message: 'config doit être un objet.' })
  config?: Record<string, unknown>;

  @ValidateIf((o: UpdateSavedViewDto) => o.is_shared !== undefined)
  @IsBoolean({ message: 'is_shared doit valoir true ou false.' })
  is_shared?: boolean;

  @ValidateIf((o: UpdateSavedViewDto) => o.is_default !== undefined)
  @IsBoolean({ message: 'is_default doit valoir true ou false.' })
  is_default?: boolean;
}

export class SavedViewListQueryDto {
  @IsOptional()
  @IsIn([...SAVED_VIEW_RESOURCES], { message: RESOURCE_MESSAGE })
  resource?: SavedViewResource;
}