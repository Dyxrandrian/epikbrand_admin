import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import {
  ClientExportQueryDto,
  ExpenseExportQueryDto,
  InvoiceExportQueryDto,
  ProjectExportQueryDto,
  SalaryExportQueryDto,
  TaskExportQueryDto,
} from '../../dto/exports/export-query.dto.js';
import { UserRole } from '../../enums/app.enums.js';
import { CurrentUser, RateLimit, Roles } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { ExportService } from '../../services/exports/export.service.js';
import type { ExportFile } from '../../services/exports/export.service.js';
import { contentDisposition } from '../../services/files/file-name.js';

const MANAGERS = [UserRole.ADMIN, UserRole.MANAGER] as const;

@RateLimit({ limit: 10, windowSeconds: 60, scope: 'user' })
@Controller('exports')
export class ExportsController {
  constructor(private readonly exports: ExportService) {}

  @Roles(...MANAGERS)
  @Get('clients')
  async clients(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query() query: ClientExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.clients(viewer, query));
  }

  @Roles(...MANAGERS)
  @Get('projects')
  async projects(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query() query: ProjectExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.projects(viewer, query));
  }

  // Tous les rôles : chacun n'exporte que ce que sa liste lui montre
  @Get('tasks')
  async tasks(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query() query: TaskExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.tasks(viewer, query));
  }

  @Roles(...MANAGERS)
  @Get('invoices')
  async invoices(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query() query: InvoiceExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.invoices(viewer, query));
  }

  @Get('expenses')
  async expenses(
    @CurrentUser() viewer: AuthenticatedUser,
    @Query() query: ExpenseExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.expenses(viewer, query));
  }

  @Roles(UserRole.ADMIN)
  @Get('salaries')
  async salaries(
    @CurrentUser() admin: AuthenticatedUser,
    @Query() query: SalaryExportQueryDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.send(res, await this.exports.salaries(admin, query));
  }

  private send(res: Response, file: ExportFile): StreamableFile {
    res.setHeader('Content-Type', file.contentType);
    res.setHeader('Content-Length', String(file.buffer.length));
    res.setHeader('Content-Disposition', contentDisposition('attachment', file.fileName));
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'private, no-store');
    return new StreamableFile(file.buffer);
  }
}