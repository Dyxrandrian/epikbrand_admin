import { Injectable } from '@nestjs/common';
import { DataSource } from 'typeorm';
import type { EntityManager } from 'typeorm';
import { BusinessRuleException, ErrorCode, ValidationFailedException } from '../../../exceptions/index.js';
import type { RawRecord } from '../csv-reader.js';
import { presetsFor } from '../import-presets.js';
import type {
  ApplyContext, ApplyResult, FieldReader, FieldSpec, ImportContext, ImportHandler, ImportedRow, ParsedRow,
} from '../import-types.js';
import { atLocalTime, normalize, parseDate, parseRelations } from '../import-values.js';
import { optional, required, shortLabel } from '../import-validation.js';
import { stale } from './stale.js';

interface Refs {
  users: Map<string, string[]>;
  existing: Set<string>;
}

const STATUS: Record<string, string[]> = {
  todo: ['todo', 'a faire', 'pas commence', 'non commence', 'backlog'],
  in_progress: ['in progress', 'en cours', 'en courrs', 'doing'],
  review: ['review', 'en revue', 'revue', 'validation', 'validation test', 'test'],
  done: ['done', 'termine', 'terminee', 'fini', 'archive', 'complete'],
};
const PRIORITY: Record<string, string[]> = {
  urgent: ['urgent', 'urgente', 'p0', 'critique'],
  high: ['high', 'haute', 'elevee', 'p1'],
  medium: ['medium', 'moyenne', 'normale', 'p2'],
  low: ['low', 'basse', 'faible', 'p3'],
};
const MAX_SUBTASKS = 50;
const MAX_ASSIGNEES = 20;

const lookup = (table: Record<string, string[]>, text: string): string | null =>
  Object.entries(table).find(([, values]) => values.includes(normalize(text)))?.[0] ?? null;

@Injectable()
export class TasksImportHandler implements ImportHandler {
  readonly type = 'tasks' as const;
  readonly label = 'Tâches';
  readonly adminOnly = false;
  readonly maxRows = 2000;
  readonly presets = presetsFor('tasks');
  readonly fields: FieldSpec[] = [
    { name: 'title', label: 'Titre', required: true, description: 'Titre de la tâche (150 caractères).', aliases: ['Titre', 'Tâche', 'Tache', 'Nom', 'User Story'] },
    { name: 'description', label: 'Description', required: false, description: 'Description (10 000 caractères).', aliases: ['Description'] },
    { name: 'status', label: 'Statut', required: false, description: 'todo (défaut), in_progress, review ou done (ou leurs équivalents français).', aliases: ['Statut', 'État', 'Etat', 'Status'] },
    { name: 'priority', label: 'Priorité', required: false, description: 'low, medium (défaut), high, urgent ; P0 à P3 acceptés.', aliases: ['Priorité', 'Priorite', 'Priority'] },
    { name: 'assignees', label: 'Responsables', required: false, description: 'Noms complets d’utilisateurs actifs, séparés par des virgules ou des points-virgules.', aliases: ['Responsables', 'Responsable', 'Assigné', 'Assigne', 'Assignés'] },
    { name: 'start_date', label: 'Début', required: false, description: 'Date de début.', aliases: ['Début', 'Debut', 'Date de début'] },
    { name: 'end_date', label: 'Échéance', required: false, description: 'Date d’échéance (17:00, heure de l’entreprise).', aliases: ['Échéance', 'Echeance', 'Date de fin', 'Date limite'] },
    { name: 'subtasks', label: 'Sous-tâches', required: false, description: 'Noms des sous-tâches, un par ligne ou séparés par des points-virgules.', aliases: ['Sous-tâches', 'Sous-taches', 'Sous tâches'] },
  ];
  readonly example = { title: 'Préparer la maquette', description: '', status: 'todo', priority: 'high', assignees: 'Rado Rakoto', start_date: '', end_date: '2026-12-15', subtasks: 'Moodboard;Croquis' };
  readonly optionsHelp = {
    project_id: 'OBLIGATOIRE : projet actif de destination (UUID). Toutes les tâches y sont créées.',
    duplicates: 'skip (défaut) ignore une tâche de même titre déjà présente dans ce projet ; create la crée quand même.',
  };

  constructor(private readonly dataSource: DataSource) { }

  async load(ctx: ImportContext): Promise<Refs> {
    const projectId = ctx.options.project_id;
    if (!projectId) {
      throw new ValidationFailedException([
        { field: 'project_id', reason: 'required', message: "Indiquez le projet de destination (project_id) : toutes les tâches y seront créées." },
      ]);
    }
    const project: unknown[] = await this.dataSource.query(
      `SELECT 1 FROM projects WHERE company_id = $1 AND id = $2 AND archived_at IS NULL`,
      [ctx.companyId, projectId],
    );
    if (project.length === 0) {
      throw new BusinessRuleException('Projet de destination introuvable ou archivé.', ErrorCode.INVALID_REFERENCE);
    }

    const users: Array<{ id: string; name: string }> = await this.dataSource.query(
      `SELECT id, name FROM users WHERE company_id = $1 AND is_active = true`,
      [ctx.companyId],
    );
    const tasks: Array<{ title: string }> = await this.dataSource.query(
      `SELECT title FROM tasks WHERE company_id = $1 AND project_id = $2 AND parent_task_id IS NULL AND archived_at IS NULL`,
      [ctx.companyId, projectId],
    );
    const refs: Refs = { users: new Map(), existing: new Set(tasks.map((t) => normalize(t.title))) };
    for (const user of users) {
      const key = normalize(user.name);
      refs.users.set(key, [...(refs.users.get(key) ?? []), user.id]);
    }
    return refs;
  }

  parse(input: { rec: RawRecord; reader: FieldReader; ctx: ImportContext }, raw: unknown): ParsedRow {
    const refs = raw as Refs;
    const { reader, ctx } = input;
    const errors: string[] = [];
    const warnings: string[] = [];

    const title = required(reader.get('title'), 'Le titre', 150, errors);

    let status = 'todo';
    const statusText = reader.get('status');
    if (statusText) {
      const found = lookup(STATUS, statusText);
      if (found) status = found;
      else warnings.push(`Statut inconnu (« ${shortLabel(statusText, 30)} ») : tâche créée « à faire ».`);
    }

    let priority = 'medium';
    const priorityText = reader.get('priority');
    if (priorityText) {
      const found = lookup(PRIORITY, priorityText);
      if (found) priority = found;
      else warnings.push(`Priorité inconnue (« ${shortLabel(priorityText, 30)} ») : « moyenne » retenue.`);
    }

    const assigneeIds: string[] = [];
    for (const name of parseRelations(reader.get('assignees')).slice(0, MAX_ASSIGNEES)) {
      const hits = refs.users.get(normalize(name)) ?? [];
      if (hits.length === 1) assigneeIds.push(hits[0]);
      else warnings.push(hits.length > 1 ? `Plusieurs utilisateurs s'appellent « ${shortLabel(name, 40)} » : ignoré.` : `Responsable « ${shortLabel(name, 40)} » introuvable : ignoré.`);
    }

    const day = (field: string, label: string): string | null => {
      const text = reader.get(field);
      if (!text) return null;
      const parsed = parseDate(text);
      if (!parsed) warnings.push(`${label} illisible (« ${shortLabel(text, 30)} ») : ignorée.`);
      return parsed;
    };
    let startDate = day('start_date', 'Date de début');
    const endDay = day('end_date', "Date d'échéance");
    if (startDate && endDay && endDay < startDate) {
      warnings.push("L'échéance précède le début : début ignoré.");
      startDate = null;
    }

    const subtasks: string[] = [];
    for (const name of reader.get('subtasks').split(/[\n;]+/).map((n) => n.trim()).filter(Boolean)) {
      const clipped = name.length > 150 ? name.slice(0, 150) : name;
      if (!subtasks.includes(clipped) && subtasks.length < MAX_SUBTASKS) subtasks.push(clipped);
    }

    const row: ParsedRow = {
      label: title ?? '(sans titre)',
      data: errors.length
        ? null
        : {
          title,
          description: optional(reader.get('description'), 'La description', 10_000, warnings),
          status,
          priority,
          assignee_ids: [...new Set(assigneeIds)],
          start_date: startDate ? atLocalTime(startDate, '09:00', ctx.timeZone).toISOString() : null,
          end_date: endDay ? atLocalTime(endDay, '17:00', ctx.timeZone).toISOString() : null,
          subtasks,
        },
      errors,
      warnings,
    };
    if (title) {
      row.dedupeKey = normalize(title);
      if (refs.existing.has(row.dedupeKey)) row.duplicateOf = 'tâche existante de même titre dans ce projet';
    }
    return row;
  }

  async apply(manager: EntityManager, ctx: ApplyContext, rows: ImportedRow[]): Promise<ApplyResult> {
    const projectId = ctx.options.project_id as string;
    const project: unknown[] = await manager.query(
      `SELECT 1 FROM projects WHERE company_id = $1 AND id = $2 AND archived_at IS NULL`,
      [ctx.companyId, projectId],
    );
    if (project.length === 0) throw stale('Le projet de destination a été archivé ou supprimé');

    const userIds = [...new Set(rows.flatMap((r) => r.data.assignee_ids as string[]))];
    if (userIds.length > 0) {
      const found: unknown[] = await manager.query(
        `SELECT id FROM users WHERE company_id = $1 AND is_active = true AND id = ANY($2::uuid[])`,
        [ctx.companyId, userIds],
      );
      if (found.length !== userIds.length) throw stale('Un responsable a été désactivé ou supprimé');
    }

    const nextPosition = new Map<string, number>();
    for (const { data: d } of rows) {
      const status = String(d.status);
      if (!nextPosition.has(status)) {
        // Même verrou de colonne que le Kanban : un déplacement simultané n'interfère pas
        await manager.query('SELECT pg_advisory_xact_lock(hashtext($1))', [`task-column:${projectId}:${status}:root`]);
        const max: Array<{ max: string }> = await manager.query(
          `SELECT COALESCE(MAX(position), 0)::text AS max FROM tasks
            WHERE company_id = $1 AND project_id = $2 AND status = $3::task_status
              AND archived_at IS NULL AND parent_task_id IS NULL`,
          [ctx.companyId, projectId, status],
        );
        nextPosition.set(status, Number(max[0].max));
      }
      const position = (nextPosition.get(status) as number) + 1000;
      nextPosition.set(status, position);
      const done = status === 'done';

      const inserted: Array<{ id: string }> = await manager.query(
        `INSERT INTO tasks (company_id, project_id, parent_task_id, title, description, status, priority,
                            position, start_date, end_date, completed_at, created_by, version)
         VALUES ($1, $2, NULL, $3, $4, $5::task_status, $6::task_priority, $7,
                 $8::timestamptz, $9::timestamptz, CASE WHEN $10::boolean THEN now() END, $11, 1)
         RETURNING id`,
        [ctx.companyId, projectId, d.title, d.description, status, d.priority, position, d.start_date, d.end_date, done, ctx.importer.id],
      );
      const taskId = inserted[0].id;

      const assignees = d.assignee_ids as string[];
      if (assignees.length > 0) {
        await manager.query(
          `INSERT INTO task_assignees (task_id, user_id) SELECT $1::uuid, u FROM unnest($2::uuid[]) AS u ON CONFLICT DO NOTHING`,
          [taskId, assignees],
        );
      }

      const subtasks = d.subtasks as string[];
      if (subtasks.length > 0) {
        await manager.query(
          `INSERT INTO tasks (company_id, project_id, parent_task_id, title, status, priority,
                              position, completed_at, created_by, version)
           SELECT $1::uuid, $2::uuid, p.id, s.title, $4::task_status, p.priority, s.pos,
                  CASE WHEN $5::boolean THEN now() END, $6::uuid, 1
             FROM tasks p, unnest($7::text[], $8::numeric[]) AS s(title, pos)
            WHERE p.id = $3::uuid AND p.company_id = $1::uuid`,
          [
            ctx.companyId, projectId, taskId, done ? 'done' : 'todo', done, ctx.importer.id,
            subtasks, subtasks.map((_, i) => (i + 1) * 1000),
          ],
        );
      }
    }
    return { created: rows.length };
  }
}