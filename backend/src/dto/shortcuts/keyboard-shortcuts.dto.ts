import { IsObject } from 'class-validator';

export class UpdateShortcutsDto {
  /** { action: touches } ; null remet l'action à sa valeur par défaut. Voir GET /me/shortcuts. */
  @IsObject({ message: 'shortcuts doit être un objet { action: touches }.' })
  shortcuts: Record<string, string | null>;
}