import { readEnum, readListSearch, type ListSearch } from '@/components/data/list-search';
import { CONFIG_LISTS, type ConfigListKey } from './config-lists-api';

/** Tri accepté par le serveur pour les six listes (ConfigItemRepository.sortableFields). */
export const CONFIG_SORTABLE = ['name'] as const;

/** Liste affichée et état de son tableau dans l'URL (R21). */
export interface ConfigListsSearch extends ListSearch {
  list?: ConfigListKey;
}

export function validateConfigListsSearch(search: Record<string, unknown>): ConfigListsSearch {
  return {
    ...readListSearch(search, CONFIG_SORTABLE),
    list: readEnum(search.list, CONFIG_LISTS),
  };
}
