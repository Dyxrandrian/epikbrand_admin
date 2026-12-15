import type { TFunction } from 'i18next';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { isApiError } from '@/api/api-error';
import { errorMessage } from '@/api/error-message';

/**
 * Pose sous chaque champ les erreurs du serveur (`error.details`, noms en snake_case comme le DTO, R8)
 * et renvoie le message général à afficher, ou `null` si tout a trouvé sa place.
 *
 * Les champs imbriqués (`lines.0.amount`) sont acceptés s'ils existent dans le formulaire.
 */
export function applyApiErrorToForm<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
  t: TFunction,
): string | null {
  if (!isApiError(error)) return errorMessage(error, t);

  const fieldErrors = error.fieldErrors();
  const fields = Object.keys(fieldErrors);
  if (fields.length === 0) return errorMessage(error, t);

  let unplaced = false;
  for (const [field, message] of Object.entries(fieldErrors)) {
    // getValues renvoie `undefined` pour un chemin inconnu du formulaire.
    if (form.getValues(field as Path<T>) === undefined) unplaced = true;
    else form.setError(field as Path<T>, { type: 'server', message });
  }
  return unplaced ? errorMessage(error, t) : null;
}
