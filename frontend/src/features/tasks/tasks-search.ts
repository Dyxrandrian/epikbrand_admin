import type { ArchivedValue } from '@/components/data/filter-bar';
import {
  readBoolean,
  readEnum,
  readListSearch,
  readText,
  type ListSearch,
} from '@/components/data/list-search';
import { TASK_PRIORITIES, TASK_STATUSES, type TaskPriority, type TaskStatus } from './tasks-api';

/** Champs triables par l'API (TaskRepository.sortableFields). */
export const TASK_SORTABLE = [
  'title',
  'status',
  'priority',
  'start_date',
  'end_date',
  'position',
  'created_at',
  'updated_at',
] as const;
export const TASK_VIEWS = ['mine', 'list', 'kanban', 'calendar'] as const;
export type TaskView = (typeof TASK_VIEWS)[number];
const ARCHIVED = ['exclude', 'only', 'include'] as const satisfies readonly ArchivedValue[];
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const readId = (value: unknown): string | undefined => {
  const text = readText(value, 36);
  return text && UUID.test(text) ? text : undefined;
};

/** État de la page Tâches dans l'URL (R21) : vue, filtres et tâche ouverte dans le panneau. */
export interface TasksSearch extends ListSearch {
  view?: TaskView;
  project_id?: string;
  status?: TaskStatus;
  priority?: TaskPriority;
  assignee_id?: string;
  label_id?: string;
  overdue?: boolean;
  archived?: ArchivedValue;
  /** « Mes tâches » : afficher aussi les terminées. */
  done?: boolean;
  /** Tâche ouverte dans le panneau de détail. */
  task?: string;
}

export function validateTasksSearch(search: Record<string, unknown>): TasksSearch {
  return {
    ...readListSearch(search, TASK_SORTABLE),
    view: readEnum(search.view, TASK_VIEWS),
    project_id: readId(search.project_id),
    status: readEnum(search.status, TASK_STATUSES),
    priority: readEnum(search.priority, TASK_PRIORITIES),
    assignee_id: readId(search.assignee_id),
    label_id: readId(search.label_id),
    overdue: readBoolean(search.overdue),
    archived: readEnum(search.archived, ARCHIVED),
    done: readBoolean(search.done),
    task: readId(search.task),
  };
}

export { readId as readTaskId };
