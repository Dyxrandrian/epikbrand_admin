import { Transform } from 'class-transformer';
import {
  IsBoolean,
  IsEmail,
  IsIn,
  IsNotEmpty,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  ValidateIf,
} from 'class-validator';
import { canonicalTimeZone, IsTimeZone } from '../time-zone.js';
import { PaginationQueryDto } from '../pagination-query.dto.js';
import { normalizeEmail, trim } from '../transforms.js';

const lower = ({ value }: { value: unknown }) =>
  typeof value === 'string' ? value.trim().toLowerCase() : value;
const SLUG = /^[a-z0-9][a-z0-9-]{1,38}[a-z0-9]$/;
const SLUG_MESSAGE =
  "L'identifiant fait 3 à 40 caractères : minuscules, chiffres et tirets, sans tiret au début ni à la fin.";

export const COMPANY_STATUSES = ['active', 'suspended'] as const;
export type CompanyStatus = (typeof COMPANY_STATUSES)[number];

/** Création d'une entreprise par le super-admin, avec l'invitation de son premier administrateur. */
export class CreatePlatformCompanyDto {
  @Transform(trim)
  @IsString({ message: "Le nom de l'entreprise doit être un texte." })
  @IsNotEmpty({ message: "Le nom de l'entreprise est obligatoire." })
  @MaxLength(100, { message: "Le nom de l'entreprise ne peut pas dépasser 100 caractères." })
  name: string;

  @Transform(lower)
  @Matches(SLUG, { message: SLUG_MESSAGE })
  slug: string;

  @Transform(trim)
  @IsString({ message: "Le nom de l'administrateur doit être un texte." })
  @IsNotEmpty({ message: "Le nom de l'administrateur est obligatoire." })
  @MaxLength(100, { message: "Le nom de l'administrateur ne peut pas dépasser 100 caractères." })
  admin_name: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: "L'adresse e-mail de l'administrateur est invalide." })
  @MaxLength(254, { message: "L'adresse e-mail est trop longue." })
  admin_email: string;

  @IsOptional()
  @Transform(({ value }) => (typeof value === 'string' ? value.trim().toUpperCase() : value))
  @Matches(/^[A-Z]{3}$/, {
    message: 'La devise doit être un code à 3 lettres (exemple : MGA, EUR, USD).',
  })
  default_currency?: string;

  @IsOptional()
  @Transform(canonicalTimeZone)
  @IsTimeZone()
  timezone?: string;
}

export class UpdatePlatformCompanyDto {
  @ValidateIf((o: UpdatePlatformCompanyDto) => o.name !== undefined)
  @Transform(trim)
  @IsString({ message: "Le nom de l'entreprise doit être un texte." })
  @IsNotEmpty({ message: "Le nom de l'entreprise est obligatoire." })
  @MaxLength(100, { message: "Le nom de l'entreprise ne peut pas dépasser 100 caractères." })
  name?: string;

  @ValidateIf((o: UpdatePlatformCompanyDto) => o.slug !== undefined)
  @Transform(lower)
  @Matches(SLUG, { message: SLUG_MESSAGE })
  slug?: string;

  @ValidateIf((o: UpdatePlatformCompanyDto) => o.status !== undefined)
  @IsIn(COMPANY_STATUSES, { message: 'status doit valoir active ou suspended.' })
  status?: CompanyStatus;
}

export class PlatformCompanyListQueryDto extends PaginationQueryDto {
  @IsOptional()
  @IsIn(COMPANY_STATUSES, { message: 'status doit valoir active ou suspended.' })
  status?: CompanyStatus;
}

export class SlugAvailabilityQueryDto {
  @Transform(lower)
  @IsString({ message: 'slug doit être un texte.' })
  @MaxLength(60, { message: 'slug est trop long.' })
  slug: string;
}

/** Ajout d'un administrateur à une entreprise : il reçoit une invitation par e-mail. */
export class AddPlatformAdminDto {
  @Transform(trim)
  @IsString({ message: 'Le nom doit être un texte.' })
  @IsNotEmpty({ message: 'Le nom est obligatoire.' })
  @MaxLength(100, { message: 'Le nom ne peut pas dépasser 100 caractères.' })
  name: string;

  @Transform(normalizeEmail)
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  @MaxLength(254, { message: "L'adresse e-mail est trop longue." })
  email: string;
}

export const DEMOTED_ROLES = ['manager', 'collaborator'] as const;

/**
 * Sur un administrateur : corriger l'e-mail (invitation non acceptée uniquement),
 * le retirer des administrateurs (rôle manager ou collaborateur), le désactiver ou le réactiver.
 */
export class UpdatePlatformAdminDto {
  @ValidateIf((o: UpdatePlatformAdminDto) => o.email !== undefined)
  @Transform(normalizeEmail)
  @IsEmail({}, { message: "L'adresse e-mail est invalide." })
  @MaxLength(254, { message: "L'adresse e-mail est trop longue." })
  email?: string;

  @ValidateIf((o: UpdatePlatformAdminDto) => o.role !== undefined)
  @IsIn(DEMOTED_ROLES, { message: 'role doit valoir manager ou collaborator.' })
  role?: (typeof DEMOTED_ROLES)[number];

  @ValidateIf((o: UpdatePlatformAdminDto) => o.is_active !== undefined)
  @IsBoolean({ message: 'is_active doit être un booléen.' })
  is_active?: boolean;
}
