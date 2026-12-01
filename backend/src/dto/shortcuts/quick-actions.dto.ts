import { IsIn, IsUUID, ValidateIf } from 'class-validator';
import { QUICK_ACTION_CONTEXTS } from '../../enums/shortcut.enums.js';
import type { QuickActionContext } from '../../enums/shortcut.enums.js';

export class QuickActionsQueryDto {
  /** Page depuis laquelle on crée (projet, client ou tâche) : les valeurs par défaut en sont déduites. */
  @ValidateIf((o: QuickActionsQueryDto) => o.context_type !== undefined || o.context_id !== undefined)
  @IsIn([...QUICK_ACTION_CONTEXTS], {
    message: `context_type doit être l'un de : ${QUICK_ACTION_CONTEXTS.join(', ')} (avec context_id).`,
  })
  context_type?: QuickActionContext;

  @ValidateIf((o: QuickActionsQueryDto) => o.context_type !== undefined || o.context_id !== undefined)
  @IsUUID('all', { message: 'context_id doit être un UUID valide (avec context_type).' })
  context_id?: string;
}