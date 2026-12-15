import type { TFunction } from 'i18next';
import { CLIENT_ERROR_CODES, isApiError } from './api-error';

/**
 * Message générique d'une erreur. Le texte du serveur, déjà en français, s'affiche tel quel (R7) ;
 * on ne traduit que ce que le serveur n'a pas dit. Pour un traitement particulier, tester `error.code`.
 */
export function errorMessage(error: unknown, t: TFunction): string {
  if (!isApiError(error)) return t('errors.unknown');
  if (error.code === CLIENT_ERROR_CODES.network) return t('errors.network');
  if (error.code === CLIENT_ERROR_CODES.timeout) return t('errors.timeout');
  if (error.message) return error.message;
  if (error.status === 429) return t('errors.tooMany', { seconds: error.retryAfterSeconds ?? 60 });
  if (error.status === 403) return t('errors.forbidden');
  if (error.status === 404) return t('errors.notFound');
  if (error.status >= 500) return t('errors.server');
  return t('errors.unknown');
}
