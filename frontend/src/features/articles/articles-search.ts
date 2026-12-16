import {
  readBoolean,
  readEnum,
  readListSearch,
  readText,
  type ListSearch,
} from '@/components/data/list-search';
import { ARCHIVED_FILTERS, type ArchivedFilter } from './articles-api';

/** Champs triables par l'API (ArticleRepository.sortableFields). */
export const ARTICLE_SORTABLE = ['title', 'created_at', 'updated_at'] as const;
export const ARTICLE_TABS = ['articles', 'structure'] as const;
export type ArticleTab = (typeof ARTICLE_TABS)[number];

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const readId = (value: unknown) => {
  const text = readText(value, 36);
  return text && UUID.test(text) ? text : undefined;
};

/** État de la base de connaissance dans l'URL (R21). */
export interface ArticlesSearch extends ListSearch {
  tab?: ArticleTab;
  section_id?: string;
  category_id?: string;
  uncategorized?: boolean;
  archived?: ArchivedFilter;
}

export function validateArticlesSearch(search: Record<string, unknown>): ArticlesSearch {
  return {
    ...readListSearch(search, ARTICLE_SORTABLE),
    tab: readEnum(search.tab, ARTICLE_TABS),
    section_id: readId(search.section_id),
    category_id: readId(search.category_id),
    uncategorized: readBoolean(search.uncategorized),
    archived: readEnum(search.archived, ARCHIVED_FILTERS),
  };
}

/** Nouvel article : section et catégorie préremplies depuis la navigation. */
export interface NewArticleSearch {
  section_id?: string;
  category_id?: string;
}

export function validateNewArticleSearch(search: Record<string, unknown>): NewArticleSearch {
  return { section_id: readId(search.section_id), category_id: readId(search.category_id) };
}
