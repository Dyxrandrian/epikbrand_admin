import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min,
} from 'class-validator';
import { PaymentMethod, UserRole } from '../../enums/app.enums.js';

const empty = ({ value }: { value: unknown }) => (value === '' ? undefined : value);
const boolish = ({ value }: { value: unknown }) =>
  value === 'true' ? true : value === 'false' ? false : value === '' ? undefined : value;

export class PreviewImportDto {
  /** JSON { champ: "nom de colonne" } : remplace la détection automatique. */
  @IsOptional() @Transform(empty) @IsString({ message: 'mapping doit être un JSON.' })
  @MaxLength(6000, { message: 'mapping est trop long.' })
  mapping?: string;

  /** Identifiant d'un préréglage, ou « none » pour ne pas en utiliser. */
  @IsOptional() @Transform(empty) @IsString({ message: 'preset doit être un texte.' })
  @MaxLength(40, { message: 'preset est trop long.' })
  preset?: string;

  @IsOptional() @Transform(empty) @IsIn(['skip', 'create'], { message: 'duplicates doit valoir skip ou create.' })
  duplicates?: 'skip' | 'create';

  /** skip (défaut) : lignes archivées ignorées, réactivables une à une à la validation ; import : toutes importées comme actives. */
  @IsOptional() @Transform(empty) @IsIn(['skip', 'import'], { message: 'archived doit valoir skip ou import.' })
  archived?: 'skip' | 'import';

  @IsOptional() @Transform(empty) @IsUUID('all', { message: 'project_id doit être un UUID valide.' })
  project_id?: string;

  @IsOptional() @Transform(empty) @IsIn(['paid', 'pending'], { message: 'status doit valoir paid ou pending.' })
  status?: 'paid' | 'pending';

  @IsOptional() @Transform(empty)
  @IsEnum(PaymentMethod, { message: `default_payment_method doit être l'un de : ${Object.values(PaymentMethod).join(', ')}.` })
  default_payment_method?: PaymentMethod;

  @IsOptional() @Transform(empty) @IsString({ message: 'default_supplier doit être un texte.' })
  @MaxLength(150, { message: 'default_supplier est trop long.' })
  default_supplier?: string;

  @IsOptional() @Transform(boolish) @IsBoolean({ message: 'create_categories doit valoir true ou false.' })
  create_categories?: boolean;

  @IsOptional() @Transform(empty)
  @IsEnum(UserRole, { message: `role doit être l'un de : ${Object.values(UserRole).join(', ')}.` })
  role?: UserRole;
}

export class CommitImportDto {
  /** Valider même s'il reste des lignes en erreur (elles sont ignorées). */
  @IsOptional() @IsBoolean({ message: 'confirm_partial doit valoir true ou false.' })
  confirm_partial?: boolean;

  /** Numéros de ligne (du fichier) de lignes archivées à importer comme actives. */
  @IsOptional()
  @IsArray({ message: 'include_rows doit être une liste de numéros de ligne.' })
  @ArrayMaxSize(2000, { message: 'include_rows est trop long.' })
  @IsInt({ each: true, message: 'Chaque numéro de ligne doit être un entier.' })
  @Min(2, { each: true, message: 'Les numéros de ligne commencent à 2 (la ligne 1 est l’en-tête).' })
  include_rows?: number[];
}

export class ImportRowsQueryDto {
  @IsOptional() @IsIn(['valid', 'duplicate', 'error', 'skipped'], { message: 'status doit valoir valid, duplicate, error ou skipped.' })
  status?: 'valid' | 'duplicate' | 'error' | 'skipped';

  @IsOptional() @Type(() => Number) @IsInt({ message: 'page doit être un entier.' }) @Min(1, { message: 'page est invalide.' })
  page?: number;

  @IsOptional() @Type(() => Number) @IsInt({ message: 'per_page doit être un entier.' })
  @Min(1, { message: 'per_page est invalide.' }) @Max(200, { message: 'per_page ne peut pas dépasser 200.' })
  per_page?: number;
}