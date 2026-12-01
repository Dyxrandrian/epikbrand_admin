import { Transform, Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
import { SEARCH_TYPES } from '../../enums/shortcut.enums.js';
import { splitCsv, trim } from '../transforms.js';

export class SearchQueryDto {
  @Transform(trim)
  @IsString({ message: 'q doit être un texte.' })
  @MinLength(2, { message: 'La recherche doit contenir au moins 2 caractères.' })
  @MaxLength(100, { message: 'La recherche ne peut pas dépasser 100 caractères.' })
  q: string;

  /** Exemple : types=client,project */
  @IsOptional()
  @Transform(splitCsv)
  @IsIn([...SEARCH_TYPES], { each: true, message: `types doit contenir : ${SEARCH_TYPES.join(', ')}.` })
  types?: string[];

  /** Résultats par groupe (5 par défaut). */
  @IsOptional()
  @Type(() => Number)
  @IsInt({ message: 'limit doit être un entier.' })
  @Min(1, { message: 'limit doit être au moins 1.' })
  @Max(8, { message: 'limit ne peut pas dépasser 8.' })
  limit?: number;
}