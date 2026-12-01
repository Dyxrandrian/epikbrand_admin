import { Injectable } from '@nestjs/common';
import { API_PREFIX } from '../../config/api-prefix.js';
import type { QuickActionsQueryDto } from '../../dto/shortcuts/quick-actions.dto.js';
import { InteractionType, TaskPriority } from '../../enums/app.enums.js';
import { ResourceNotFoundException } from '../../exceptions/index.js';
import { ProjectRepository } from '../../repository/project.repository.js';
import { TaskRepository } from '../../repository/task.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { viewerOf } from '../tasks/task-rules.js';
import { EntityResolverService, refKey } from './entity-resolver.service.js';

export interface Field {
  name: string;
  type: 'text' | 'uuid' | 'number' | 'date' | 'datetime' | 'enum' | 'items';
  required: boolean;
  in: 'body' | 'path';
  hint?: string;
  options?: string[];
}

interface ActionSpec {
  key: string;
  label: string;
  description: string;
  endpoint: string;
  managersOnly: boolean;
  /** Valeurs imposées par l'action (ex. type=quote). */
  fixed?: Record<string, unknown>;
  fields: Field[];
  follow_up?: Record<string, string>;
}

const field = (
  name: string,
  type: Field['type'],
  required: boolean,
  extra: Partial<Pick<Field, 'hint' | 'options' | 'in'>> = {},
): Field => ({ name, type, required, in: 'body', ...extra });

const api = (path: string): string => `/${API_PREFIX}${path}`;
const LINE_HINT = 'Une ligne suffit : [{ description, quantity, unit_price }].';

/** Création simplifiée : le minimum de champs, le reste se complète ensuite sur la fiche. */
const ACTIONS: readonly ActionSpec[] = [
  {
    key: 'new_task', label: 'Nouvelle tâche', managersOnly: true,
    description: 'Titre et projet ; le reste est facultatif.',
    endpoint: api('/tasks'),
    fields: [
      field('title', 'text', true), field('project_id', 'uuid', true),
      field('parent_task_id', 'uuid', false, { hint: 'Pour créer une sous-tâche.' }),
      field('priority', 'enum', false, { options: Object.values(TaskPriority) }),
      field('end_date', 'datetime', false, { hint: 'ISO 8601 avec fuseau.' }),
    ],
  },
  {
    key: 'new_client', label: 'Nouveau client', managersOnly: true,
    description: "Nom de l'entreprise cliente ; contact, e-mail et téléphone facultatifs.",
    endpoint: api('/clients'),
    fields: [
      field('company_name', 'text', true), field('contact_name', 'text', false),
      field('email', 'text', false), field('phone', 'text', false),
    ],
  },
  {
    key: 'new_project', label: 'Nouveau projet', managersOnly: true,
    description: 'Client et titre ; budget et échéance facultatifs.',
    endpoint: api('/projects'),
    fields: [
      field('client_id', 'uuid', true), field('title', 'text', true),
      field('budget_ht', 'number', false), field('deadline', 'date', false),
    ],
  },
  {
    key: 'new_interaction', label: 'Nouvelle interaction', managersOnly: false,
    description: 'Type et résumé, sur la fiche du client.',
    endpoint: api('/clients/{client_id}/interactions'),
    fields: [
      field('client_id', 'uuid', true, { in: 'path' }),
      field('type', 'enum', true, { options: Object.values(InteractionType) }),
      field('summary', 'text', true),
    ],
  },
  {
    key: 'new_quote', label: 'Nouveau devis', managersOnly: true,
    description: 'Client et une ligne.',
    endpoint: api('/invoices'), fixed: { type: 'quote' },
    fields: [
      field('client_id', 'uuid', true), field('project_id', 'uuid', false),
      field('items', 'items', true, { hint: LINE_HINT }),
    ],
  },
  {
    key: 'new_invoice', label: 'Nouvelle facture', managersOnly: true,
    description: 'Client et une ligne ; elle reste un brouillon jusqu\'à son émission.',
    endpoint: api('/invoices'), fixed: { type: 'invoice' },
    fields: [
      field('client_id', 'uuid', true), field('project_id', 'uuid', false),
      field('items', 'items', true, { hint: LINE_HINT }),
    ],
  },
  {
    key: 'new_expense', label: 'Nouvelle dépense', managersOnly: false,
    description: 'Titre, fournisseur et montant HT ; le justificatif s\'ajoute à part.',
    endpoint: api('/expenses'),
    fields: [
      field('title', 'text', true), field('supplier_name', 'text', true), field('amount_ht', 'number', true),
      field('vat_rate', 'number', false, { hint: '0.2 = 20 %.' }), field('project_id', 'uuid', false),
    ],
    follow_up: {
      receipt_upload: `POST ${api('/files')} (multipart, purpose=receipt)`,
      receipt_attach: `PUT ${api('/expenses/{id}/receipt')} avec file_id`,
    },
  },
  {
    key: 'new_leave_request', label: 'Nouvelle demande de congé', managersOnly: false,
    description: 'Type, dates de début et de fin.',
    endpoint: api('/leave-requests'),
    fields: [
      field('leave_type_id', 'uuid', true), field('start_date', 'date', true), field('end_date', 'date', true),
    ],
  },
  {
    key: 'new_training_request', label: 'Nouvelle demande de formation', managersOnly: false,
    description: 'Nom de la formation.',
    endpoint: api('/training-requests'),
    fields: [field('training_name', 'text', true), field('description', 'text', false)],
  },
  {
    key: 'new_article', label: 'Nouvel article', managersOnly: true,
    description: 'Titre et section ; le contenu se rédige ensuite.',
    endpoint: api('/articles'),
    fields: [field('title', 'text', true), field('section_id', 'uuid', true), field('category_id', 'uuid', false)],
  },
];

interface ContextInfo {
  type: 'project' | 'client' | 'task';
  id: string;
  projectId?: string;
  clientId?: string;
  /** Tâche de premier niveau : on peut lui ajouter une sous-tâche. */
  allowsSubtask?: boolean;
}

/** Valeurs par défaut tirées de la page d'où l'on crée (contrat 14.2). */
function defaultsFor(key: string, c: ContextInfo): Record<string, unknown> {
  const d: Record<string, unknown> = {};
  switch (key) {
    case 'new_task':
      if (c.projectId) d.project_id = c.projectId;
      if (c.type === 'task' && c.allowsSubtask) d.parent_task_id = c.id;
      break;
    case 'new_project':
      if (c.type === 'client') d.client_id = c.id;
      break;
    case 'new_interaction':
      if (c.clientId) d.client_id = c.clientId;
      break;
    case 'new_quote':
    case 'new_invoice':
      if (c.clientId) d.client_id = c.clientId;
      if (c.projectId && c.type === 'project') d.project_id = c.projectId;
      break;
    case 'new_expense':
      if (c.projectId) d.project_id = c.projectId;
      break;
  }
  return d;
}

@Injectable()
export class QuickActionsService {
  constructor(
    private readonly resolver: EntityResolverService,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
  ) {}

  /** Seules les actions autorisées pour le rôle sont listées. */
  async list(viewer: AuthenticatedUser, query: QuickActionsQueryDto) {
    const managers = isManagerOrAdmin(viewer);
    const context =
      query.context_type && query.context_id
        ? await this.loadContext(viewer, query.context_type, query.context_id)
        : null;

    return {
      context: context ? { type: context.type, id: context.id } : null,
      actions: ACTIONS.filter((spec) => managers || !spec.managersOnly).map((spec) => {
        const defaults = context ? defaultsFor(spec.key, context) : {};
        return {
          key: spec.key,
          label: spec.label,
          description: spec.description,
          method: 'POST' as const,
          endpoint: spec.endpoint,
          fixed: spec.fixed ?? {},
          defaults,
          context_applied: Object.keys(defaults).length > 0,
          fields: spec.fields,
          ...(spec.follow_up ? { follow_up: spec.follow_up } : {}),
        };
      }),
    };
  }

  /** 404 si l'objet n'existe pas ou n'est pas visible par cet utilisateur. */
  private async loadContext(
    viewer: AuthenticatedUser,
    type: ContextInfo['type'],
    id: string,
  ): Promise<ContextInfo> {
    const { companyId } = viewer;
    const ctx = viewerOf(viewer);

    if (type === 'task') {
      const task = await this.tasks.getVisible(companyId, id, ctx); // 404
      return { type, id, projectId: task.projectId, allowsSubtask: task.parentTaskId === null };
    }

    const resolved = await this.resolver.resolve(viewer, [{ type, id }]);
    if (!resolved.has(refKey(type, id))) {
      throw new ResourceNotFoundException(type === 'project' ? 'Projet' : 'Client');
    }
    if (type === 'client') return { type, id, clientId: id };

    // Le client d'un projet n'est lu que pour admin et manager
    const clientId = ctx.privileged ? (await this.projects.getById(companyId, id)).clientId : undefined;
    return { type, id, projectId: id, clientId };
  }
}