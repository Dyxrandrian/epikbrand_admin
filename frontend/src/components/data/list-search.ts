import type { SortingState } from '@tanstack/react-table';

/**
 * Paramètres communs d'une liste, gardés dans l'URL (R21) : liens partageables et retour arrière correct.
 * Les noms suivent l'API (R8) : `page`, `per_page`, `q`, `sort`.
 */
export interface ListSearch {
  page?: number;
  per_page?: number;
  q?: string;
  sort?: string;
}

export const PER_PAGE_OPTIONS = [25, 50, 100] as const;
export const DEFAULT_PER_PAGE = 25;

/* Lecture tolérante : une valeur invalide dans l'URL est ignorée, jamais une erreur. */

export function readPage(value: unknown): number | undefined {
  const number =
    typeof value === 'number' ? value : typeof value === 'string' ? Number(value) : Number.NaN;
  return Number.isInteger(number) && number >= 1 ? number : undefined;
}

export function readPerPage(value: unknown): number | undefined {
  const number = readPage(value);
  return number !== undefined && number <= 100 ? number : undefined;
}

export function readText(value: unknown, maxLength = 200): string | undefined {
  if (typeof value !== 'string' && typeof value !== 'number') return undefined;
  const text = String(value).trim().slice(0, maxLength);
  return text || undefined;
}

export function readEnum<T extends string>(value: unknown, values: readonly T[]): T | undefined {
  return values.find((candidate) => candidate === value);
}

export function readBoolean(value: unknown): boolean | undefined {
  if (value === true || value === 'true') return true;
  if (value === false || value === 'false') return false;
  return undefined;
}

/** `-created_at,name` : on ne garde que les champs triables par l'API pour cette liste. */
export function readSort(value: unknown, sortable: readonly string[]): string | undefined {
  if (typeof value !== 'string') return undefined;
  const parts = value
    .split(',')
    .map((part) => part.trim())
    .filter((part) => sortable.includes(part.replace(/^-/, '')));
  return parts.length ? parts.join(',') : undefined;
}

export function readListSearch(
  search: Record<string, unknown>,
  sortable: readonly string[],
): ListSearch {
  return {
    page: readPage(search.page),
    per_page: readPerPage(search.per_page),
    q: readText(search.q),
    sort: readSort(search.sort, sortable),
  };
}

export function sortToSorting(sort: string | undefined): SortingState {
  if (!sort) return [];
  return sort
    .split(',')
    .map((part) => ({ id: part.replace(/^-/, ''), desc: part.startsWith('-') }));
}

export function sortingToSort(sorting: SortingState): string | undefined {
  if (!sorting.length) return undefined;
  return sorting.map(({ id, desc }) => (desc ? `-${id}` : id)).join(',');
}
