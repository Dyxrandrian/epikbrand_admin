export const IMPORT_TYPES = ['clients', 'projects', 'tasks', 'expenses', 'users'] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];
export type ImportRowStatus = 'valid' | 'duplicate' | 'error' | 'skipped';