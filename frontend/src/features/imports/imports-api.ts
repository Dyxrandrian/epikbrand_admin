import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { api } from '@/api/client';
import { ApiError } from '@/api/api-error';
import { createIdempotencyKey } from '@/api/idempotency';
import { uploadMultipart } from '@/api/upload';
import { unwrap, unwrapVoid } from '@/api/unwrap';
import { fileNameFrom, saveBlob } from '@/lib/download';
import {
  commitSchema,
  importTypesSchema,
  previewSchema,
  rowsPageSchema,
  type ImportType,
  type RowStatus,
} from './imports-schemas';

/** Clés de cache (R20). */
export const importKeys = {
  all: ['imports'] as const,
  types: () => [...importKeys.all, 'types'] as const,
  rows: (id: string, status: RowStatus | undefined, page: number) =>
    [...importKeys.all, 'rows', id, status ?? 'all', page] as const,
};

export function useImportTypes() {
  return useQuery({
    queryKey: importKeys.types(),
    queryFn: async () => importTypesSchema.parse(unwrap(await api.GET('/imports/types'))),
    staleTime: 30 * 60_000,
  });
}

/** Options d'analyse (multipart, en texte) ; `mapping` : `{ champ: "colonne" }`. */
export interface PreviewOptions {
  mapping?: Record<string, string>;
  duplicates?: 'skip' | 'create';
  archived?: 'skip' | 'import';
  project_id?: string;
  status?: 'paid' | 'pending';
  default_payment_method?: string;
  default_supplier?: string;
  create_categories?: boolean;
  role?: 'admin' | 'manager' | 'collaborator';
}

/** Analyse le fichier sans rien écrire ; le serveur garde un brouillon 24 h. */
export async function previewImport(
  type: ImportType,
  file: File,
  options: PreviewOptions,
  onProgress?: (ratio: number) => void,
) {
  const body = await uploadMultipart({
    path: `/imports/${type}/preview`,
    form: () => {
      const form = new FormData();
      form.append('file', file, file.name);
      for (const [key, value] of Object.entries(options)) {
        if (value === undefined || value === '') continue;
        if (key === 'mapping') {
          if (Object.keys(value as object).length) form.append(key, JSON.stringify(value));
        } else form.append(key, String(value));
      }
      return form;
    },
    onProgress: onProgress ? (p) => onProgress(p.ratio) : undefined,
  });
  return previewSchema.parse((body as { data: unknown }).data);
}

export function useImportRows(id: string, status: RowStatus | undefined, page: number) {
  return useQuery({
    queryKey: importKeys.rows(id, status, page),
    queryFn: async () =>
      rowsPageSchema.parse(
        unwrap(
          await api.GET('/imports/{id}/rows', {
            params: { path: { id }, query: { status, page, per_page: 50 } },
          }),
        ),
      ),
    placeholderData: keepPreviousData,
  });
}

export function useCommitImport() {
  return useMutation({
    mutationFn: async ({
      id,
      confirmPartial,
      includeRows,
      key,
    }: {
      id: string;
      confirmPartial: boolean;
      includeRows: number[];
      /** Même clé si la requête est rejouée : un seul import pour un clic. */
      key: string;
    }) =>
      commitSchema.parse(
        unwrap(
          await api.POST('/imports/{id}/commit', {
            params: { path: { id }, header: { 'Idempotency-Key': key } },
            body: { confirm_partial: confirmPartial || undefined, include_rows: includeRows },
          }),
        ),
      ),
  });
}

export function useDiscardImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) =>
      unwrapVoid(await api.DELETE('/imports/{id}', { params: { path: { id } } })),
    onSettled: () => queryClient.removeQueries({ queryKey: [...importKeys.all, 'rows'] }),
  });
}

export { createIdempotencyKey };

export async function downloadTemplate(type: ImportType): Promise<void> {
  const { data, error, response } = await api.GET('/imports/types/{type}/template', {
    params: { path: { type } },
    parseAs: 'blob',
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  saveBlob(data as Blob, fileNameFrom(response, `modele-import-${type}.csv`));
}

/* ---------------------------------------------------------------- Exports */

export const EXPORT_RESOURCES = [
  'clients',
  'projects',
  'tasks',
  'invoices',
  'expenses',
  'salaries',
] as const;
export type ExportResource = (typeof EXPORT_RESOURCES)[number];
export type ExportFormat = 'csv' | 'xlsx';
export type ExportSeparator = 'semicolon' | 'comma';

/** Pagination et inclusions ne concernent pas un export : seuls les filtres et le tri passent. */
const NOT_EXPORTED = new Set(['page', 'per_page', 'include']);

/**
 * Exporte la liste avec ses filtres actifs, par fetch authentifié (R15).
 * 10 000 lignes au plus (EXPORT_TOO_LARGE) ; 10 exports par minute.
 */
export async function exportList(
  resource: ExportResource,
  filters: object,
  format: ExportFormat,
  separator: ExportSeparator,
): Promise<void> {
  const query: Record<string, unknown> = { format };
  if (format === 'csv') query.separator = separator;
  for (const [key, value] of Object.entries(filters)) {
    if (NOT_EXPORTED.has(key) || value === undefined || value === null || value === '') continue;
    if (Array.isArray(value) && value.length === 0) continue;
    query[key] = value;
  }
  const { data, error, response } = await api.GET(`/exports/${resource}` as '/exports/clients', {
    params: { query: query as never },
    parseAs: 'blob',
  });
  if (error !== undefined || !data) throw ApiError.fromResponse(response, error);
  saveBlob(data as Blob, fileNameFrom(response, `${resource}.${format}`));
}
