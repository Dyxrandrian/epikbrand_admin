import { Injectable } from '@nestjs/common';
import type { ShortcutEntityType } from '../../enums/shortcut.enums.js';
import { ArticleRepository } from '../../repository/article.repository.js';
import { ClientRepository } from '../../repository/client.repository.js';
import { InvoiceRepository } from '../../repository/invoice.repository.js';
import { ProjectRepository } from '../../repository/project.repository.js';
import { TaskRepository } from '../../repository/task.repository.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { viewerOf } from '../tasks/task-rules.js';
import { dashboardById } from './dashboard-catalog.js';
import { entityLink } from './entity-links.js';
import { articleText, clientText, invoiceText, projectText, taskText } from './entity-texts.js';
import type { EntryText } from './entity-texts.js';

export interface EntityRef {
  type: string;
  id: string;
}

export interface ResolvedEntity extends EntryText {
  type: ShortcutEntityType;
  id: string;
  link: string;
}

export const refKey = (type: string, id: string): string => `${type}:${id}`;

@Injectable()
export class EntityResolverService {
  constructor(
    private readonly clients: ClientRepository,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly invoices: InvoiceRepository,
    private readonly articles: ArticleRepository,
  ) {}

  /**
   * Seuls les objets existants, actifs et visibles par ce lecteur sont renvoyés (clé « type:id »).
   * Un objet absent du résultat n'existe pas, est archivé ou n'est pas accessible : on ne distingue pas.
   */
  async resolve(
    viewer: AuthenticatedUser,
    refs: readonly EntityRef[],
  ): Promise<Map<string, ResolvedEntity>> {
    const { companyId } = viewer;
    const ctx = viewerOf(viewer);
    const out = new Map<string, ResolvedEntity>();

    const idsOf = (type: ShortcutEntityType): string[] => [
      ...new Set(refs.filter((ref) => ref.type === type).map((ref) => ref.id)),
    ];
    const put = (type: ShortcutEntityType, id: string, text: EntryText): void => {
      out.set(refKey(type, id), { type, id, ...text, link: entityLink(type, id) });
    };

    const jobs: Array<Promise<void>> = [];

    const clientIds = idsOf('client');
    if (clientIds.length > 0) {
      jobs.push(
        this.clients
          .summaries(companyId, { ids: clientIds, limit: clientIds.length })
          .then((rows) => rows.forEach((row) => put('client', row.id, clientText(row)))),
      );
    }

    const projectIds = idsOf('project');
    if (projectIds.length > 0) {
      jobs.push(
        this.projects
          .summaries(companyId, ctx, { ids: projectIds, limit: projectIds.length })
          .then((rows) => rows.forEach((row) => put('project', row.id, projectText(row)))),
      );
    }

    const taskIds = idsOf('task');
    if (taskIds.length > 0) {
      jobs.push(
        this.tasks
          .summaries(companyId, ctx, { ids: taskIds, limit: taskIds.length })
          .then((rows) => rows.forEach((row) => put('task', row.id, taskText(row)))),
      );
    }

    const articleIds = idsOf('article');
    if (articleIds.length > 0) {
      jobs.push(
        this.articles
          .summaries(companyId, { ids: articleIds, limit: articleIds.length })
          .then((rows) => rows.forEach((row) => put('article', row.id, articleText(row)))),
      );
    }

    // Finances : admin et manager seulement
    const invoiceIds = ctx.privileged ? idsOf('invoice') : [];
    if (invoiceIds.length > 0) {
      jobs.push(
        this.invoices
          .summaries(companyId, { ids: invoiceIds, limit: invoiceIds.length })
          .then((rows) => rows.forEach((row) => put('invoice', row.id, invoiceText(row)))),
      );
    }

    for (const id of idsOf('dashboard')) {
      const dashboard = dashboardById(id);
      if (dashboard && (ctx.privileged || !dashboard.managersOnly)) {
        out.set(refKey('dashboard', id), {
          type: 'dashboard',
          id,
          title: dashboard.title,
          subtitle: 'Tableau de bord',
          link: dashboard.link,
        });
      }
    }

    await Promise.all(jobs);
    return out;
  }
}