import {
  ExpenseRecurrence, ExpenseStatus, InvoiceDocumentType, InvoicePaymentStatus,
  ProjectStatus, TaskPriority, TaskStatus,
} from '../../enums/app.enums.js';
import type { SavedViewResource } from '../../enums/shortcut.enums.js';
import { ValidationFailedException } from '../../exceptions/index.js';
import type { ErrorDetail } from '../../exceptions/index.js';

type FilterSpec =
  | { kind: 'uuid'; me?: boolean }
  | { kind: 'bool' }
  | { kind: 'enum'; values: readonly string[] }
  | { kind: 'csvEnum'; values: readonly string[] }
  | { kind: 'date' }
  | { kind: 'text' };

interface ResourceSpec {
  label: string;
  managersOnly: boolean;
  filters: Record<string, FilterSpec>;
  sort: readonly string[];
  columns: readonly string[];
}

const values = (source: object): string[] => Object.values(source) as string[];
const ARCHIVED = ['exclude', 'include', 'only'];
const uuid: FilterSpec = { kind: 'uuid' };
const meUuid: FilterSpec = { kind: 'uuid', me: true };
const bool: FilterSpec = { kind: 'bool' };
const date: FilterSpec = { kind: 'date' };
const text: FilterSpec = { kind: 'text' };

/** Les filtres reprennent les paramètres réellement acceptés par chaque liste de l'API. */
export const VIEW_RESOURCES: Record<SavedViewResource, ResourceSpec> = {
  tasks: {
    label: 'Tâches',
    managersOnly: false,
    filters: {
      q: text, project_id: uuid, parent_task_id: uuid, top_level: bool,
      status: { kind: 'enum', values: values(TaskStatus) },
      priority: { kind: 'enum', values: values(TaskPriority) },
      label_id: uuid, assignee_id: meUuid, unassigned: bool, overdue: bool,
      due_from: date, due_to: date,
      archived: { kind: 'enum', values: ARCHIVED },
    },
    sort: ['title', 'status', 'priority', 'start_date', 'end_date', 'position', 'created_at', 'updated_at'],
    columns: ['title', 'status', 'priority', 'project', 'assignees', 'labels', 'start_date', 'end_date', 'progress', 'comments', 'created_at', 'updated_at'],
  },
  projects: {
    label: 'Projets',
    managersOnly: false,
    filters: {
      q: text,
      status: { kind: 'enum', values: values(ProjectStatus) },
      client_id: uuid,
      deadline: { kind: 'enum', values: ['overdue', 'this_week', 'this_month'] },
      archived: { kind: 'enum', values: ARCHIVED },
    },
    sort: ['title', 'status', 'deadline', 'budget_ht', 'created_at', 'updated_at'],
    columns: ['title', 'client', 'status', 'deadline', 'progress', 'budget_ht', 'team', 'created_at'],
  },
  clients: {
    label: 'Clients',
    managersOnly: false,
    filters: {
      q: text, archived: { kind: 'enum', values: ARCHIVED }, has_projects: bool, has_unpaid_invoices: bool,
    },
    sort: ['company_name', 'created_at', 'updated_at'],
    columns: ['company_name', 'contact_name', 'email', 'phone', 'projects', 'balance_due', 'created_at'],
  },
  invoices: {
    label: 'Factures et devis',
    managersOnly: true,
    filters: {
      q: text,
      type: { kind: 'csvEnum', values: values(InvoiceDocumentType) },
      status: { kind: 'csvEnum', values: values(InvoicePaymentStatus) },
      client_id: uuid, project_id: uuid,
      issue_from: date, issue_to: date, due_from: date, due_to: date,
      overdue: bool, unpaid: bool,
    },
    sort: ['issue_date', 'due_date', 'invoice_number', 'total_ttc', 'status', 'created_at'],
    columns: ['invoice_number', 'type', 'client', 'project', 'issue_date', 'due_date', 'total_ttc', 'balance_due', 'status'],
  },
  expenses: {
    label: 'Dépenses',
    managersOnly: false,
    filters: {
      q: text,
      status: { kind: 'csvEnum', values: values(ExpenseStatus) },
      category_id: uuid, project_id: uuid, user_id: meUuid, supplier: text,
      date_from: date, date_to: date, due_from: date, due_to: date,
      overdue: bool, recurring: bool,
      recurrence: { kind: 'enum', values: values(ExpenseRecurrence) },
      has_receipt: bool, awaiting_validation: bool,
    },
    sort: ['expense_date', 'due_date', 'amount_ttc', 'title', 'status', 'created_at'],
    columns: ['title', 'supplier_name', 'category', 'project', 'amount_ht', 'amount_ttc', 'expense_date', 'due_date', 'status', 'receipt'],
  },
  articles: {
    label: 'Articles',
    managersOnly: false,
    filters: {
      q: text, section_id: uuid, category_id: uuid, uncategorized: bool, updated_by: meUuid,
      archived: { kind: 'enum', values: ARCHIVED },
    },
    sort: ['title', 'created_at', 'updated_at'],
    columns: ['title', 'section', 'category', 'updated_by', 'updated_at'],
  },
};

export const MANAGER_ONLY_RESOURCES: readonly SavedViewResource[] = (
  Object.keys(VIEW_RESOURCES) as SavedViewResource[]
).filter((resource) => VIEW_RESOURCES[resource].managersOnly);

export interface ViewConfig {
  filters?: Record<string, string | boolean>;
  sort?: string;
  columns?: string[];
  per_page?: number;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const SORT = /^-?[a-z0-9_]+(,-?[a-z0-9_]+)*$/;
const MAX_CONFIG_BYTES = 8000;

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

function validDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const parsed = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}

/** Valide et normalise la configuration d'une vue ; 400 avec le chemin de chaque problème. */
export function validateViewConfig(resource: SavedViewResource, raw: unknown): ViewConfig {
  const spec = VIEW_RESOURCES[resource];
  const problems: ErrorDetail[] = [];
  const fail = (field: string, reason: string, message: string): void => {
    if (problems.length < 20) problems.push({ field, reason, message });
  };

  if (!isRecord(raw)) {
    throw new ValidationFailedException([
      { field: 'config', reason: 'invalidConfig', message: 'config doit être un objet.' },
    ]);
  }
  const out: ViewConfig = {};

  for (const key of Object.keys(raw)) {
    if (!['filters', 'sort', 'columns', 'per_page'].includes(key)) {
      fail(`config.${key}`, 'unknownKey', 'Clé non autorisée (filters, sort, columns, per_page).');
    }
  }

  // ----- Filtres -----
  if (raw.filters !== undefined) {
    if (!isRecord(raw.filters)) {
      fail('config.filters', 'invalidFilters', 'filters doit être un objet.');
    } else {
      const filters: Record<string, string | boolean> = {};
      for (const [name, value] of Object.entries(raw.filters)) {
        const path = `config.filters.${name}`;
        const filter = Object.hasOwn(spec.filters, name) ? spec.filters[name] : undefined;
        if (!filter) {
          fail(path, 'unknownFilter', `Filtre inconnu pour « ${resource} » : ${name}. Disponibles : ${Object.keys(spec.filters).join(', ')}.`);
          continue;
        }
        const clean = cleanFilter(filter, value, path, fail);
        if (clean !== undefined) filters[name] = clean;
      }
      if (Object.keys(filters).length > 0) out.filters = filters;
    }
  }

  // ----- Tri -----
  if (raw.sort !== undefined) {
    if (typeof raw.sort !== 'string' || !SORT.test(raw.sort)) {
      fail('config.sort', 'invalidSort', 'sort doit ressembler à : -created_at,title');
    } else {
      const fields = raw.sort.split(',').map((part) => part.replace(/^-/, ''));
      const unknown = fields.filter((field) => !spec.sort.includes(field));
      if (unknown.length > 0 || fields.length > 3) {
        fail('config.sort', 'sortFieldNotAllowed', `Tri impossible (3 champs au plus). Champs autorisés : ${spec.sort.join(', ')}.`);
      } else {
        out.sort = raw.sort;
      }
    }
  }

  // ----- Colonnes -----
  if (raw.columns !== undefined) {
    if (!Array.isArray(raw.columns) || raw.columns.length > 30 || raw.columns.some((c) => typeof c !== 'string')) {
      fail('config.columns', 'invalidColumns', 'columns doit être une liste de 30 noms au plus.');
    } else {
      const columns = [...new Set(raw.columns as string[])];
      const unknown = columns.filter((column) => !spec.columns.includes(column));
      if (unknown.length > 0) {
        fail('config.columns', 'unknownColumn', `Colonnes inconnues : ${unknown.join(', ')}. Disponibles : ${spec.columns.join(', ')}.`);
      } else {
        out.columns = columns;
      }
    }
  }

  // ----- Taille de page -----
  if (raw.per_page !== undefined) {
    if (!Number.isInteger(raw.per_page) || (raw.per_page as number) < 1 || (raw.per_page as number) > 100) {
      fail('config.per_page', 'invalidPerPage', 'per_page doit être un entier de 1 à 100.');
    } else {
      out.per_page = raw.per_page as number;
    }
  }

  if (problems.length === 0 && JSON.stringify(out).length > MAX_CONFIG_BYTES) {
    fail('config', 'tooLarge', `La configuration ne peut pas dépasser ${MAX_CONFIG_BYTES} caractères.`);
  }
  if (problems.length > 0) throw new ValidationFailedException(problems);
  return out;
}

function cleanFilter(
  filter: FilterSpec,
  value: unknown,
  path: string,
  fail: (field: string, reason: string, message: string) => void,
): string | boolean | undefined {
  const bad = (message: string): undefined => {
    fail(path, 'invalidFilter', message);
    return undefined;
  };

  switch (filter.kind) {
    case 'bool':
      return typeof value === 'boolean' ? value : bad('Un booléen (true ou false) est attendu.');
    case 'uuid':
      if (typeof value === 'string' && (UUID.test(value) || (filter.me && value === 'me'))) return value;
      return bad(filter.me ? 'Un UUID, ou « me » (l\'utilisateur courant), est attendu.' : 'Un UUID est attendu.');
    case 'date':
      return typeof value === 'string' && validDay(value) ? value : bad('Une date AAAA-MM-JJ est attendue.');
    case 'text': {
      const clean = typeof value === 'string' ? value.trim() : '';
      return clean && clean.length <= 200 ? clean : bad('Un texte de 1 à 200 caractères est attendu.');
    }
    case 'enum':
      return typeof value === 'string' && filter.values.includes(value)
        ? value
        : bad(`Valeur attendue : ${filter.values.join(', ')}.`);
    case 'csvEnum': {
      const tokens = (Array.isArray(value) ? value : typeof value === 'string' ? value.split(',') : [])
        .map((token) => (typeof token === 'string' ? token.trim() : ''))
        .filter(Boolean);
      const unique = [...new Set(tokens)];
      return unique.length > 0 && unique.every((token) => filter.values.includes(token))
        ? unique.join(',')
        : bad(`Une ou plusieurs valeurs parmi : ${filter.values.join(', ')}.`);
    }
  }
}

/** Description des listes, pour construire l'interface de création d'une vue. */
export function describeResources(managers: boolean) {
  return (Object.keys(VIEW_RESOURCES) as SavedViewResource[])
    .filter((resource) => managers || !VIEW_RESOURCES[resource].managersOnly)
    .map((resource) => {
      const spec = VIEW_RESOURCES[resource];
      return {
        resource,
        label: spec.label,
        filters: Object.entries(spec.filters).map(([name, filter]) => ({
          name,
          kind: filter.kind,
          ...('values' in filter ? { values: filter.values } : {}),
          ...('me' in filter && filter.me ? { allows_me: true } : {}),
        })),
        sort: spec.sort,
        columns: spec.columns,
        per_page: { min: 1, max: 100 },
      };
    });
}