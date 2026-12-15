import type { ArchivedValue } from '@/components/data/filter-bar';
import {
  readBoolean,
  readEnum,
  readListSearch,
  type ListSearch,
} from '@/components/data/list-search';

/** Champs triables par l'API (ClientRepository.sortableFields). */
export const CLIENT_SORTABLE = ['company_name', 'created_at', 'updated_at'] as const;
const ARCHIVED = ['exclude', 'only', 'include'] as const satisfies readonly ArchivedValue[];

/** État de la liste des clients dans l'URL (R21). */
export interface ClientsSearch extends ListSearch {
  archived?: ArchivedValue;
  has_projects?: boolean;
  has_unpaid_invoices?: boolean;
}

export function validateClientsSearch(search: Record<string, unknown>): ClientsSearch {
  return {
    ...readListSearch(search, CLIENT_SORTABLE),
    archived: readEnum(search.archived, ARCHIVED),
    has_projects: readBoolean(search.has_projects),
    has_unpaid_invoices: readBoolean(search.has_unpaid_invoices),
  };
}
