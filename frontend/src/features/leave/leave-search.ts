import { readEnum, readListSearch, readText, type ListSearch } from '@/components/data/list-search';
import {
  CALENDAR_VIEWS,
  REQUEST_STATUSES,
  type CalendarView,
  type RequestStatus,
} from './leave-api';

/** Champs triables par l'API (LeaveRequestRepository.sortableFields). */
export const LEAVE_SORTABLE = ['start_date', 'end_date', 'days_count', 'created_at'] as const;

/**
 * Onglets. Collaborateur : ses demandes, le calendrier, ses soldes.
 * Admin et manager : en plus la file d'approbation et toutes les demandes ; les soldes de chacun.
 */
export const LEAVE_TABS = ['approvals', 'mine', 'all', 'calendar', 'balances'] as const;
export type LeaveTab = (typeof LEAVE_TABS)[number];
export const PRIVILEGED_LEAVE_TABS: readonly LeaveTab[] = ['approvals', 'all'];

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export const readDate = (value: unknown) => {
  const text = readText(value, 10);
  return text && DATE.test(text) ? text : undefined;
};
export const readId = (value: unknown) => {
  const text = readText(value, 36);
  return text && UUID.test(text) ? text : undefined;
};
const readYear = (value: unknown) => {
  const year = Number(value);
  return Number.isInteger(year) && year >= 2000 && year <= 2100 ? year : undefined;
};

/** État de la page Congés dans l'URL (R21). */
export interface LeaveSearch extends ListSearch {
  tab?: LeaveTab;
  status?: RequestStatus;
  user_id?: string;
  leave_type_id?: string;
  from?: string;
  to?: string;
  /** Calendrier. */
  view?: CalendarView;
  date?: string;
  /** Soldes. */
  year?: number;
}

export function validateLeaveSearch(search: Record<string, unknown>): LeaveSearch {
  return {
    ...readListSearch(search, LEAVE_SORTABLE),
    tab: readEnum(search.tab, LEAVE_TABS),
    status: readEnum(search.status, REQUEST_STATUSES),
    user_id: readId(search.user_id),
    leave_type_id: readId(search.leave_type_id),
    from: readDate(search.from),
    to: readDate(search.to),
    view: readEnum(search.view, CALENDAR_VIEWS),
    date: readDate(search.date),
    year: readYear(search.year),
  };
}
