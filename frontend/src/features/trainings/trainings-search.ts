import { readEnum, readListSearch, type ListSearch } from '@/components/data/list-search';
import { readDate, readId, REQUEST_STATUSES, type RequestStatus } from '@/features/leave';

/** Champs triables par l'API (TrainingRequestRepository.sortableFields). */
export const TRAINING_SORTABLE = ['created_at', 'reviewed_at', 'training_name'] as const;

/** Collaborateur : ses demandes. Admin et manager : file d'approbation, toutes, bilan par personne. */
export const TRAINING_TABS = ['approvals', 'mine', 'all', 'summary'] as const;
export type TrainingTab = (typeof TRAINING_TABS)[number];
export const PRIVILEGED_TRAINING_TABS: readonly TrainingTab[] = ['approvals', 'all', 'summary'];

export interface TrainingsSearch extends ListSearch {
  tab?: TrainingTab;
  status?: RequestStatus;
  user_id?: string;
  from?: string;
  to?: string;
}

export function validateTrainingsSearch(search: Record<string, unknown>): TrainingsSearch {
  return {
    ...readListSearch(search, TRAINING_SORTABLE),
    tab: readEnum(search.tab, TRAINING_TABS),
    status: readEnum(search.status, REQUEST_STATUSES),
    user_id: readId(search.user_id),
    from: readDate(search.from),
    to: readDate(search.to),
  };
}
