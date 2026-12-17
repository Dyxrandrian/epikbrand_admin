import { SetMetadata } from '@nestjs/common';

export const PLATFORM_ADMIN_KEY = 'platformAdmin';

/**
 * Réservé au super-administrateur de la plateforme (console des entreprises).
 * Indépendant des rôles d'entreprise : un admin d'entreprise n'y a pas accès.
 */
export const PlatformAdmin = () => SetMetadata(PLATFORM_ADMIN_KEY, true);
