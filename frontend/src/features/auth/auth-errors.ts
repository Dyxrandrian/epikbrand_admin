import type { TFunction } from 'i18next';
import type { FieldValues, Path, UseFormReturn } from 'react-hook-form';
import { isApiError } from '@/api/api-error';

/** Message affiché pour une erreur, choisi d'après le code (R7), jamais d'après le texte du serveur. */
export function authErrorMessage(error: unknown, t: TFunction): string {
  if (!isApiError(error)) return t('errors.unknown');
  switch (error.code) {
    case 'INVALID_CREDENTIALS':
      return t('auth.errors.invalidCredentials');
    case 'ACCOUNT_LOCKED':
      return t('auth.errors.accountLocked');
    case 'ACCOUNT_DISABLED':
      return t('auth.errors.accountDisabled');
    case 'EMAIL_NOT_VERIFIED':
      return t('auth.errors.emailNotVerified');
    case 'COMPANY_SUSPENDED':
      return t('auth.errors.companySuspended');
    case 'REGISTRATION_CLOSED':
      return t('auth.errors.registrationClosed');
    case 'INVALID_TOKEN':
    case 'TOKEN_EXPIRED':
      return t('auth.errors.invalidToken');
    case 'INVALID_CURRENT_PASSWORD':
      return t('auth.errors.invalidCurrentPassword');
    case 'DUPLICATE_RESOURCE':
      return t('auth.errors.duplicate');
    case 'TOO_MANY_REQUESTS':
      return t('auth.errors.tooMany', { seconds: error.retryAfterSeconds ?? 60 });
    case 'NETWORK_ERROR':
      return t('errors.network');
    case 'TIMEOUT':
      return t('errors.timeout');
    default:
      return t('errors.unknown');
  }
}

/**
 * Pose les erreurs de validation du serveur sous les champs du formulaire.
 * Les champs du formulaire portent les noms du DTO. Renvoie le message général à afficher.
 */
export function applyApiError<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
  t: TFunction,
): string | null {
  if (isApiError(error) && error.code === 'VALIDATION_FAILED') {
    const known = Object.keys(form.getValues());
    let leftover = false;
    for (const [field, message] of Object.entries(error.fieldErrors())) {
      if (known.includes(field)) form.setError(field as Path<T>, { message });
      else leftover = true;
    }
    return leftover ? t('auth.errors.invalidForm') : null;
  }
  return authErrorMessage(error, t);
}
