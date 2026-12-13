import { applyDecorators } from '@nestjs/common';
import { IsIn, IsOptional } from 'class-validator';
import { ClientListQueryDto } from '../clients/client-list-query.dto.js';
import { ExpenseListQueryDto } from '../expenses/expense-list-query.dto.js';
import { InvoiceListQueryDto } from '../invoices/invoice-list-query.dto.js';
import { SalaryListQueryDto } from '../payroll/salary.dto.js';
import { ProjectListQueryDto } from '../projects/project-list-query.dto.js';
import { TaskListQueryDto } from '../tasks/task-list-query.dto.js';

export const EXPORT_FORMATS = ['csv', 'xlsx'] as const;
export const EXPORT_SEPARATORS = ['semicolon', 'comma'] as const;
export type ExportFormat = (typeof EXPORT_FORMATS)[number];
export type ExportSeparator = (typeof EXPORT_SEPARATORS)[number];

const FormatField = () =>
  applyDecorators(
    IsOptional(),
    IsIn([...EXPORT_FORMATS], { message: 'format doit valoir csv ou xlsx.' }),
  );
const SeparatorField = () =>
  applyDecorators(
    IsOptional(),
    IsIn([...EXPORT_SEPARATORS], { message: 'separator doit valoir semicolon ou comma.' }),
  );

/** page et per_page sont acceptés mais ignorés : l'export parcourt toutes les pages. */
export interface ExportQueryBase {
  page: number;
  per_page: number;
  format?: ExportFormat;
  separator?: ExportSeparator;
}

export class ClientExportQueryDto extends ClientListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}
export class ProjectExportQueryDto extends ProjectListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}
export class TaskExportQueryDto extends TaskListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}
export class InvoiceExportQueryDto extends InvoiceListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}
export class ExpenseExportQueryDto extends ExpenseListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}
export class SalaryExportQueryDto extends SalaryListQueryDto {
  @FormatField() format?: ExportFormat;
  @SeparatorField() separator?: ExportSeparator;
}