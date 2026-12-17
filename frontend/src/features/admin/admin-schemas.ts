import { z } from 'zod';

/* Le contrat décrit ces réponses comme des objets libres : formes tirées du backend
   (jobs/job-admin.service.ts, services/reports/report-subscription.service.ts) et vérifiées (R9). */

export const JOB_NAMES = [
  'overdue-invoices',
  'recurring-expenses',
  'due-reminders',
  'approval-reminders',
  'periodic-reports',
  'purge-notifications',
  'purge-trash',
  'purge-orphan-files',
  'purge-audit-logs',
] as const;
export type JobName = (typeof JOB_NAMES)[number];

const resultSchema = z.record(z.string(), z.unknown()).nullable();

export const jobRunSchema = z.object({
  status: z.enum(['running', 'succeeded', 'failed']),
  triggered_by: z.enum(['schedule', 'manual']),
  attempts: z.number(),
  started_at: z.string(),
  finished_at: z.string().nullable(),
  result: resultSchema,
  error: z.string().nullable(),
});

export const jobsSchema = z.object({
  enabled: z.boolean(),
  run_at: z.string(),
  jobs: z.array(
    z.object({
      name: z.enum(JOB_NAMES),
      description: z.string(),
      last_run: jobRunSchema.nullable(),
    }),
  ),
});

export const runOutcomeSchema = z.discriminatedUnion('status', [
  z.object({ job: z.enum(JOB_NAMES), status: z.literal('succeeded'), result: resultSchema }),
  z.object({ job: z.enum(JOB_NAMES), status: z.literal('failed'), error: z.string().nullable() }),
  z.object({ job: z.enum(JOB_NAMES), status: z.literal('skipped'), message: z.string() }),
]);

export const REPORT_FREQUENCIES = ['weekly', 'monthly'] as const;
export type ReportFrequency = (typeof REPORT_FREQUENCIES)[number];

export const subscriptionSchema = z.object({
  subscribed: z.boolean(),
  frequency: z.enum(REPORT_FREQUENCIES).nullable(),
  is_active: z.boolean(),
  last_report_period: z.string().nullable(),
  schedule: z.string().nullable(),
});

export const testReportSchema = z.object({
  sent: z.boolean(),
  frequency: z.enum(REPORT_FREQUENCIES),
});

/** Le contrat annonce `changes` en texte ; le serveur renvoie un objet `{ before?, after? }`. */
export const auditLogSchema = z.object({
  id: z.coerce.string(),
  user_id: z.string().nullable(),
  action: z.string(),
  entity_type: z.string(),
  entity_id: z.string().nullable(),
  changes: z.unknown().nullable(),
  ip_address: z.string().nullable(),
  created_at: z.string(),
});

/* Filtres acceptés par GET /audit-logs (contrat). */
export const AUDIT_ENTITY_TYPES = [
  'company',
  'user',
  'client',
  'project',
  'task',
  'invoice',
  'expense',
  'salary',
  'article',
] as const;
export const AUDIT_ACTIONS = [
  'create',
  'update',
  'delete',
  'archive',
  'restore',
  'view',
  'export',
  'login',
  'account_locked',
  'password_changed',
  'password_reset',
  'invitation_accepted',
] as const;
export type AuditEntityType = (typeof AUDIT_ENTITY_TYPES)[number];
export type AuditAction = (typeof AUDIT_ACTIONS)[number];

export type JobsInfo = z.infer<typeof jobsSchema>;
export type JobInfo = JobsInfo['jobs'][number];
export type JobRun = z.infer<typeof jobRunSchema>;
export type RunOutcome = z.infer<typeof runOutcomeSchema>;
export type ReportSubscription = z.infer<typeof subscriptionSchema>;
export type AuditLog = z.infer<typeof auditLogSchema>;
