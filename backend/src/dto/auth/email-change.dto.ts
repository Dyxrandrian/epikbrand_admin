import { Transform } from 'class-transformer';
import { IsEmail, IsNotEmpty, IsString, MaxLength } from 'class-validator';
import { MAX_PASSWORD_LENGTH } from '../../security/auth.constants.js';
import { normalizeEmail } from '../transforms.js';

/** Demande de changement d'adresse : la nouvelle adresse reçoit un lien de confirmation. */
export class RequestEmailChangeDto {
  @Transform(normalizeEmail)
  @IsEmail({}, { message: "La nouvelle adresse e-mail est invalide." })
  @MaxLength(254, { message: "L'adresse e-mail est trop longue." })
  new_email: string;

  @IsString({ message: 'Le mot de passe actuel doit être un texte.' })
  @IsNotEmpty({ message: 'Le mot de passe actuel est obligatoire.' })
  @MaxLength(MAX_PASSWORD_LENGTH, { message: 'Mot de passe trop long.' })
  current_password: string;
}
