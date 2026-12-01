import { Injectable, Logger } from '@nestjs/common';
import type { SearchQueryDto } from '../../dto/shortcuts/search.dto.js';
import { SEARCH_TYPES } from '../../enums/shortcut.enums.js';
import type { SearchType } from '../../enums/shortcut.enums.js';
import { ArticleRepository } from '../../repository/article.repository.js';
import { ClientRepository } from '../../repository/client.repository.js';
import { CompanyRepository } from '../../repository/company.repository.js';
import { ExpenseRepository } from '../../repository/expense.repository.js';
import { FileRepository } from '../../repository/file.repository.js';
import { InvoiceRepository } from '../../repository/invoice.repository.js';
import { ProjectRepository } from '../../repository/project.repository.js';
import type { SummaryViewer } from '../../repository/summaries.js';
import { TaskRepository } from '../../repository/task.repository.js';
import { UserRepository } from '../../repository/user.repository.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { privateFilePath } from '../files/file-paths.js';
import { viewerOf } from '../tasks/task-rules.js';
import { entityLink } from './entity-links.js';
import {
  articleText, clientText, expenseText, fileText, invoiceText, projectText, taskText, userText,
} from './entity-texts.js';
import type { EntryText } from './entity-texts.js';

const DEFAULT_LIMIT = 5;

/** Ordre d'affichage des groupes. Finances : admin et manager seulement (contrat 14.1). */
const GROUPS: ReadonlyArray<{ type: SearchType; label: string; managersOnly: boolean }> = [
  { type: 'client', label: 'Clients', managersOnly: false },
  { type: 'project', label: 'Projets', managersOnly: false },
  { type: 'task', label: 'Tâches', managersOnly: false },
  { type: 'invoice', label: 'Factures et devis', managersOnly: true },
  { type: 'expense', label: 'Dépenses', managersOnly: true },
  { type: 'article', label: 'Articles', managersOnly: false },
  { type: 'user', label: 'Personnes', managersOnly: false },
  { type: 'file', label: 'Fichiers', managersOnly: false },
];

export interface SearchItem extends EntryText {
  id: string;
  type: SearchType;
  link: string;
  status?: string;
  file_type?: string;
  url?: string;
}

@Injectable()
export class GlobalSearchService {
  private readonly logger = new Logger(GlobalSearchService.name);

  constructor(
    private readonly clients: ClientRepository,
    private readonly projects: ProjectRepository,
    private readonly tasks: TaskRepository,
    private readonly invoices: InvoiceRepository,
    private readonly expenses: ExpenseRepository,
    private readonly articles: ArticleRepository,
    private readonly users: UserRepository,
    private readonly files: FileRepository,
    private readonly companies: CompanyRepository,
  ) {}

  /**
   * Une seule route interroge tous les types en parallèle. Un type en échec n'empêche pas les
   * autres (partial: true). Les droits sont ceux des listes : rien n'est trouvé sans y avoir accès.
   */
  async search(viewer: AuthenticatedUser, query: SearchQueryDto) {
    const started = Date.now();
    const ctx = viewerOf(viewer);
    const limit = query.limit ?? DEFAULT_LIMIT;
    const wanted = new Set<string>(query.types ?? SEARCH_TYPES);

    const groups = GROUPS.filter(
      (group) => wanted.has(group.type) && (ctx.privileged || !group.managersOnly),
    );
    const settled = await Promise.allSettled(
      groups.map((group) => this.run(group.type, viewer, ctx, query.q, limit)),
    );

    let partial = false;
    const results: Array<{ type: SearchType; label: string; count: number; items: SearchItem[] }> = [];
    settled.forEach((outcome, index) => {
      const group = groups[index];
      if (outcome.status === 'rejected') {
        partial = true;
        this.logger.error(
          `Recherche « ${group.type} » en échec`,
          outcome.reason instanceof Error ? outcome.reason.stack : String(outcome.reason),
        );
        return;
      }
      if (outcome.value.length > 0) {
        results.push({ type: group.type, label: group.label, count: outcome.value.length, items: outcome.value });
      }
    });

    return {
      q: query.q,
      partial,
      total_results: results.reduce((sum, group) => sum + group.count, 0),
      took_ms: Date.now() - started,
      groups: results,
    };
  }

  private item(
    type: SearchType,
    id: string,
    text: EntryText,
    extra: Partial<SearchItem> = {},
  ): SearchItem {
    return { id, type, ...text, link: entityLink(type, id), ...extra };
  }

  private async run(
    type: SearchType,
    viewer: AuthenticatedUser,
    ctx: SummaryViewer,
    q: string,
    limit: number,
  ): Promise<SearchItem[]> {
    const { companyId } = viewer;
    const options = { q, limit };

    switch (type) {
      case 'client':
        return (await this.clients.summaries(companyId, options)).map((r) =>
          this.item('client', r.id, clientText(r)),
        );
      case 'project':
        return (await this.projects.summaries(companyId, ctx, options)).map((r) =>
          this.item('project', r.id, projectText(r), { status: r.status }),
        );
      case 'task':
        return (await this.tasks.summaries(companyId, ctx, options)).map((r) =>
          this.item('task', r.id, taskText(r), { status: r.status }),
        );
      case 'invoice':
        return (await this.invoices.summaries(companyId, options)).map((r) =>
          this.item('invoice', r.id, invoiceText(r), { status: r.status }),
        );
      case 'expense': {
        const company = await this.companies.getById(companyId);
        return (await this.expenses.summaries(companyId, ctx, options)).map((r) =>
          this.item('expense', r.id, expenseText(r, company.defaultCurrency), { status: r.status }),
        );
      }
      case 'article':
        return (await this.articles.summaries(companyId, options)).map((r) =>
          this.item('article', r.id, articleText(r)),
        );
      case 'user':
        return (await this.users.summaries(companyId, ctx, options)).map((r) =>
          this.item('user', r.id, userText(r)),
        );
      case 'file':
        return (await this.files.summaries(companyId, ctx, options)).map((r) =>
          this.item('file', r.id, fileText(r), { file_type: r.fileType, url: privateFilePath(r.id) }),
        );
    }
  }
}