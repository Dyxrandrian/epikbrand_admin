import { z } from 'zod';

/* Le contrat décrit ces réponses comme des objets libres : formes tirées du backend
   (services/imports/import.service.ts) et vérifiées à la réception (R9). */

export const IMPORT_TYPES = ['clients', 'projects', 'tasks', 'expenses', 'users'] as const;
export type ImportType = (typeof IMPORT_TYPES)[number];

export const ROW_STATUSES = ['valid', 'duplicate', 'error', 'skipped'] as const;
export type RowStatus = (typeof ROW_STATUSES)[number];

export const importTypesSchema = z.object({
  max_file_size_mb: z.number(),
  format: z.string(),
  types: z.array(
    z.object({
      type: z.enum(IMPORT_TYPES),
      label: z.string(),
      admin_only: z.boolean(),
      max_rows: z.number(),
      fields: z.array(
        z.object({
          name: z.string(),
          label: z.string(),
          required: z.boolean(),
          description: z.string().nullish(),
        }),
      ),
      presets: z.array(
        z.object({ id: z.string(), label: z.string(), description: z.string().nullish() }),
      ),
      options: z.record(z.string(), z.string()).default({}),
    }),
  ),
});

const countsSchema = z.object({
  total: z.number(),
  valid: z.number(),
  duplicate: z.number(),
  error: z.number(),
  skipped: z.number(),
  archived_skipped: z.number(),
  with_warnings: z.number(),
});

const mappingSchema = z.object({
  detected: z.record(z.string(), z.string().nullable()),
  unmapped: z.array(z.string()),
});

export const importRowSchema = z.object({
  line: z.number(),
  status: z.enum(ROW_STATUSES),
  archived: z.boolean(),
  label: z.string(),
  data: z.record(z.string(), z.unknown()).nullable(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  note: z.string().nullish(),
  duplicate_of: z.string().nullish(),
});

const problemSchema = z.object({
  line: z.number(),
  label: z.string(),
  errors: z.array(z.string()),
  warnings: z.array(z.string()),
  duplicate_of: z.string().nullish(),
});

export const previewSchema = z.object({
  id: z.string(),
  type: z.enum(IMPORT_TYPES),
  source: z.string(),
  expires_at: z.string(),
  file_name: z.string(),
  delimiter: z.string(),
  previously_imported_at: z.string().nullish(),
  mapping: mappingSchema,
  options: z.record(z.string(), z.unknown()),
  archived_policy: z.enum(['skip', 'import']),
  counts: countsSchema,
  can_commit: z.boolean(),
  errors: z.array(problemSchema),
  archived_rows: z.array(problemSchema),
  sample: z.array(importRowSchema),
});

export const rowsPageSchema = z.object({
  data: z.array(importRowSchema),
  meta: z.object({
    page: z.number(),
    per_page: z.number(),
    total: z.number(),
    total_pages: z.number(),
  }),
});

export const commitSchema = z.object({
  id: z.string(),
  created: z.number(),
  reactivated_archived: z.number(),
  skipped_duplicates: z.number(),
  skipped_errors: z.number(),
  skipped_archived: z.number(),
  completed_on: z.string().nullish(),
  already_committed: z.boolean(),
});

export type ImportTypesInfo = z.infer<typeof importTypesSchema>;
export type ImportTypeInfo = ImportTypesInfo['types'][number];
export type ImportPreview = z.infer<typeof previewSchema>;
export type ImportRow = z.infer<typeof importRowSchema>;
export type ImportResult = z.infer<typeof commitSchema>;
