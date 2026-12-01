export const RECENT_ENTITY_TYPES = ['project', 'client', 'task', 'article', 'invoice'] as const;
export type RecentEntityType = (typeof RECENT_ENTITY_TYPES)[number];

export const SHORTCUT_ENTITY_TYPES = [...RECENT_ENTITY_TYPES, 'dashboard'] as const;
export type ShortcutEntityType = (typeof SHORTCUT_ENTITY_TYPES)[number];

export const SEARCH_TYPES = [
  'client', 'project', 'task', 'invoice', 'expense', 'article', 'user', 'file',
] as const;
export type SearchType = (typeof SEARCH_TYPES)[number];

export const SAVED_VIEW_RESOURCES = [
  'tasks', 'projects', 'clients', 'invoices', 'expenses', 'articles',
] as const;
export type SavedViewResource = (typeof SAVED_VIEW_RESOURCES)[number];

export const QUICK_ACTION_CONTEXTS = ['project', 'client', 'task'] as const;
export type QuickActionContext = (typeof QUICK_ACTION_CONTEXTS)[number];