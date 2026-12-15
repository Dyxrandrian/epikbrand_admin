import { ROLES } from '@/api/permissions.generated';
import type { Role } from '@/api/permissions';
import {
  readBoolean,
  readEnum,
  readListSearch,
  readText,
  type ListSearch,
} from '@/components/data/list-search';

/** Champs triables par l'API (UserRepository.sortableFields). */
export const USER_SORTABLE = ['name', 'email', 'job_title', 'created_at'] as const;

/** État de la liste dans l'URL (R21), y compris la fiche ouverte en aperçu. */
export interface UsersSearch extends ListSearch {
  role?: Role;
  is_active?: boolean;
  /** Identifiant de l'utilisateur affiché dans le panneau d'aperçu. */
  preview?: string;
}

export function validateUsersSearch(search: Record<string, unknown>): UsersSearch {
  return {
    ...readListSearch(search, USER_SORTABLE),
    role: readEnum(search.role, ROLES),
    is_active: readBoolean(search.is_active),
    preview: readText(search.preview, 36),
  };
}
