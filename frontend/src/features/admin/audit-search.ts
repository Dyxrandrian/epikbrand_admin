import { readEnum, readPage, readPerPage, readText } from '@/components/data/list-search';
import {
  AUDIT_ACTIONS,
  AUDIT_ENTITY_TYPES,
  type AuditAction,
  type AuditEntityType,
} from './admin-schemas';

/** État du journal d'audit dans l'URL (R21). Dates en AAAA-MM-JJ, converties à l'envoi. */
export interface AuditSearch {
  page?: number;
  per_page?: number;
  entity_type?: AuditEntityType;
  action?: AuditAction;
  user_id?: string;
  entity_id?: string;
  from?: string;
  to?: string;
}

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const readDate = (value: unknown) => {
  const text = readText(value, 10);
  return text && DATE.test(text) ? text : undefined;
};
const readId = (value: unknown) => {
  const text = readText(value, 36);
  return text && UUID.test(text) ? text : undefined;
};

export function validateAuditSearch(search: Record<string, unknown>): AuditSearch {
  return {
    page: readPage(search.page),
    per_page: readPerPage(search.per_page),
    entity_type: readEnum(search.entity_type, AUDIT_ENTITY_TYPES),
    action: readEnum(search.action, AUDIT_ACTIONS),
    user_id: readId(search.user_id),
    entity_id: readId(search.entity_id),
    from: readDate(search.from),
    to: readDate(search.to),
  };
}
