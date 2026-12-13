import { Module } from '@nestjs/common';
import { ExportsController } from '../controller/exports/exports.controller.js';
import { ExportService } from '../services/exports/export.service.js';
import { CompanyModule } from './company.module.js';
import { CrmModule } from './crm.module.js';
import { ExpensesModule } from './expenses.module.js';
import { InvoicesModule } from './invoices.module.js';
import { PayrollModule } from './payroll.module.js';
import { ProjectsModule } from './projects.module.js';
import { TasksModule } from './tasks.module.js';

@Module({
  imports: [
    CompanyModule,
    CrmModule,
    ProjectsModule,
    TasksModule,
    InvoicesModule,
    ExpensesModule,
    PayrollModule,
  ],
  controllers: [ExportsController],
  providers: [ExportService],
})
export class ExportsModule {}