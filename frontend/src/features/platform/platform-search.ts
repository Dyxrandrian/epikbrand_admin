import { readEnum, readListSearch } from '@/components/data/list-search';

export const COMPANY_SORTABLE = ['name', 'slug', 'created_at'] as const;
export const COMPANY_STATUSES = ['active', 'suspended'] as const;

/** État de la console dans l'URL (R21). */
export interface CompaniesSearch {
  page?: number;
  per_page?: number;
  q?: string;
  sort?: string;
  status?: (typeof COMPANY_STATUSES)[number];
}

export function validateCompaniesSearch(search: Record<string, unknown>): CompaniesSearch {
  return {
    ...readListSearch(search, COMPANY_SORTABLE),
    status: readEnum(search.status, COMPANY_STATUSES),
  };
}
