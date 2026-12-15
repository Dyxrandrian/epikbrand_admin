import type { ArchivedValue } from '@/components/data/filter-bar';
import { readEnum, readListSearch, readText, type ListSearch } from '@/components/data/list-search';
import {
  DEADLINE_FILTERS,
  PROJECT_STATUSES,
  type DeadlineFilter,
  type ProjectStatus,
} from './projects-api';

/** Champs triables par l'API (ProjectRepository.sortableFields) ; budget_ht : admin et manager. */
export const PROJECT_SORTABLE = [
  'title',
  'status',
  'deadline',
  'budget_ht',
  'created_at',
  'updated_at',
] as const;
const ARCHIVED = ['exclude', 'only', 'include'] as const satisfies readonly ArchivedValue[];

export interface ProjectsSearch extends ListSearch {
  archived?: ArchivedValue;
  status?: ProjectStatus;
  client_id?: string;
  deadline?: DeadlineFilter;
}

export function validateProjectsSearch(search: Record<string, unknown>): ProjectsSearch {
  return {
    ...readListSearch(search, PROJECT_SORTABLE),
    archived: readEnum(search.archived, ARCHIVED),
    status: readEnum(search.status, PROJECT_STATUSES),
    client_id: readText(search.client_id, 36),
    deadline: readEnum(search.deadline, DEADLINE_FILTERS),
  };
}

export const PROJECT_TABS = ['tasks', 'files', 'team', 'profitability'] as const;
export type ProjectTab = (typeof PROJECT_TABS)[number];

/** Onglet ouvert de la fiche projet, dans l'URL (R21). */
export interface ProjectSearch {
  tab?: ProjectTab;
}

export function validateProjectSearch(search: Record<string, unknown>): ProjectSearch {
  return { tab: readEnum(search.tab, PROJECT_TABS) };
}
