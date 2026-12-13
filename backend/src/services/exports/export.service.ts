import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PaginatedResult } from '../../dto/index.js';
import type {
  ClientExportQueryDto,
  ExpenseExportQueryDto,
  ExportQueryBase,
  InvoiceExportQueryDto,
  ProjectExportQueryDto,
  SalaryExportQueryDto,
  TaskExportQueryDto,
} from '../../dto/exports/export-query.dto.js';
import { AuditAction, AuditEntityType } from '../../enums/audit.enums.js';
import { BusinessRuleException, ErrorCode } from '../../exceptions/index.js';
import { CompanyRepository } from '../../repository/company.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { AuditService } from '../audit/audit.service.js';
import { ClientService } from '../clients/client.service.js';
import { ExpenseService } from '../expenses/expense.service.js';
import { InvoiceService } from '../invoices/invoice.service.js';
import { SalaryService } from '../payroll/salary.service.js';
import { todayIn } from '../projects/project-dates.js';
import { ProjectService } from '../projects/project.service.js';
import { TaskService } from '../tasks/task.service.js';
import {
  CLIENT_COLUMNS,
  EXPENSE_COLUMNS,
  INVOICE_COLUMNS,
  SALARY_COLUMNS,
  TASK_COLUMNS,
  projectColumns,
} from './export-columns.js';
import { buildCsv, buildXlsx } from './export-formats.js';
import type { ExportColumn } from './export-formats.js';

const PAGE_SIZE = 100; // maximum accepté par les listes
const DEFAULT_MAX_ROWS = 10_000;
const NOT_FILTERS = new Set(['page', 'per_page', 'format', 'separator']);

const CONTENT_TYPES = {
  csv: 'text/csv; charset=utf-8',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
} as const;

export interface ExportFile {
  buffer: Buffer;
  fileName: string;
  contentType: string;
}

interface Spec<T> {
  resource: string;
  entity: AuditEntityType;
  sheet: string;
  columns: ExportColumn<T>[];
  /** Lit la page courante de `query` : l'export modifie query.page avant chaque appel. */
  fetch: () => Promise<PaginatedResult<T>>;
}

@Injectable()
export class ExportService {
  private readonly maxRows: number;

  constructor(
    config: ConfigService,
    private readonly companies: CompanyRepository,
    private readonly audit: AuditService,
    private readonly clientService: ClientService,
    private readonly projectService: ProjectService,
    private readonly taskService: TaskService,
    private readonly invoiceService: InvoiceService,
    private readonly expenseService: ExpenseService,
    private readonly salaryService: SalaryService,
  ) {
    const raw = Number(config.get('EXPORT_MAX_ROWS') ?? DEFAULT_MAX_ROWS);
    this.maxRows = Number.isInteger(raw) && raw > 0 ? raw : DEFAULT_MAX_ROWS;
  }

  // Chaque export réutilise list() du service de la ressource : filtres, tri et droits y sont déjà.

  clients(viewer: AuthenticatedUser, query: ClientExportQueryDto) {
    return this.run(viewer, query, {
      resource: 'clients',
      entity: AuditEntityType.CLIENT,
      sheet: 'Clients',
      columns: CLIENT_COLUMNS,
      fetch: () => this.clientService.list(viewer, query),
    });
  }

  projects(viewer: AuthenticatedUser, query: ProjectExportQueryDto) {
    query.include = ['client']; // le nom du client est exporté
    return this.run(viewer, query, {
      resource: 'projets',
      entity: AuditEntityType.PROJECT,
      sheet: 'Projets',
      columns: projectColumns(isManagerOrAdmin(viewer)),
      fetch: () => this.projectService.list(viewer, query),
    });
  }

  tasks(viewer: AuthenticatedUser, query: TaskExportQueryDto) {
    query.include = ['project'];
    return this.run(viewer, query, {
      resource: 'taches',
      entity: AuditEntityType.TASK,
      sheet: 'Tâches',
      columns: TASK_COLUMNS,
      fetch: () => this.taskService.list(viewer, query),
    });
  }

  invoices(viewer: AuthenticatedUser, query: InvoiceExportQueryDto) {
    return this.run(viewer, query, {
      resource: 'factures',
      entity: AuditEntityType.INVOICE,
      sheet: 'Factures et devis',
      columns: INVOICE_COLUMNS,
      fetch: () => this.invoiceService.list(viewer, query),
    });
  }

  expenses(viewer: AuthenticatedUser, query: ExpenseExportQueryDto) {
    query.include = ['category', 'project', 'user'];
    return this.run(viewer, query, {
      resource: 'depenses',
      entity: AuditEntityType.EXPENSE,
      sheet: 'Dépenses',
      columns: EXPENSE_COLUMNS,
      fetch: () => this.expenseService.list(viewer, query),
    });
  }

  salaries(admin: AuthenticatedUser, query: SalaryExportQueryDto) {
    return this.run(admin, query, {
      resource: 'salaires',
      entity: AuditEntityType.SALARY,
      sheet: 'Salaires',
      columns: SALARY_COLUMNS,
      fetch: () => this.salaryService.list(admin, query),
    });
  }

  // ---------- Moteur commun ----------

  private async run<T>(
    viewer: AuthenticatedUser,
    query: ExportQueryBase,
    spec: Spec<T>,
  ): Promise<ExportFile> {
    const company = await this.companies.getById(viewer.companyId);
    const format = query.format ?? 'csv';
    const separator = query.separator === 'comma' ? ',' : ';';
    const filters = this.filtersOf(query);

    const rows = await this.collect(query, spec.fetch);

    const options = { timeZone: company.timezone, separator } as const;
    const buffer =
      format === 'xlsx'
        ? await buildXlsx(spec.sheet, company.name, spec.columns, rows, options)
        : buildCsv(spec.columns, rows, options);

    // Écrit AVANT de renvoyer le fichier : si le journal échoue, l'export échoue
    await this.audit.record({
      action: AuditAction.EXPORT,
      entityType: spec.entity,
      companyId: viewer.companyId,
      userId: viewer.id,
      changes: { after: { format, rows: rows.length, filters } },
    });

    return {
      buffer,
      fileName: `${spec.resource}-${todayIn(company.timezone)}.${format}`,
      contentType: CONTENT_TYPES[format],
    };
  }

  /** Parcourt toutes les pages de la liste ; refuse au-delà du plafond. */
  private async collect<T>(
    query: ExportQueryBase,
    fetch: () => Promise<PaginatedResult<T>>,
  ): Promise<T[]> {
    query.per_page = PAGE_SIZE;
    query.page = 1;

    const first = await fetch();
    if (first.total > this.maxRows) {
      throw new BusinessRuleException(
        `Cet export contient ${first.total} lignes, pour un maximum de ${this.maxRows}. Affinez les filtres (période, statut, client…).`,
        ErrorCode.EXPORT_TOO_LARGE,
        { rows: first.total, max_rows: this.maxRows },
      );
    }

    const rows = [...first.items];
    for (let page = 2; page <= first.totalPages; page++) {
      query.page = page;
      rows.push(...(await fetch()).items);
    }
    return rows;
  }

  private filtersOf(query: ExportQueryBase): Record<string, unknown> {
    return Object.fromEntries(
      Object.entries(query).filter(([key, value]) => value !== undefined && !NOT_FILTERS.has(key)),
    );
  }
}