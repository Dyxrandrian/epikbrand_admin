import {
  readBoolean,
  readEnum,
  readListSearch,
  type ListSearch,
} from '@/components/data/list-search';
import { FILE_CATEGORIES, type FileCategory } from './files-api';

/** Champs triables par l'API (FileRepository.sortableFields). */
export const FILE_SORTABLE = ['created_at', 'file_name', 'file_size'] as const;
const LISTED_PURPOSES = ['attachment', 'receipt'] as const;

export interface FilesSearch extends ListSearch {
  category?: FileCategory;
  purpose?: (typeof LISTED_PURPOSES)[number];
  /** Seulement mes envois (`uploaded_by` = moi). */
  mine?: boolean;
}

export function validateFilesSearch(search: Record<string, unknown>): FilesSearch {
  return {
    ...readListSearch(search, FILE_SORTABLE),
    category: readEnum(search.category, FILE_CATEGORIES),
    purpose: readEnum(search.purpose, LISTED_PURPOSES),
    mine: readBoolean(search.mine),
  };
}
