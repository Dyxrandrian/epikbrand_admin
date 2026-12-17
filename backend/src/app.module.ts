import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv } from './config/env.validation.js';
import { buildAppDataSourceOptions } from './database/database.config.js';
import { HealthModule } from './module/health.module.js';
import { SecurityModule } from './module/security.module.js';
import { AuthModule } from './module/auth.module.js';
import { ProfileModule } from './module/profile.module.js';
import { AuditModule } from './module/audit.module.js';
import { CompanyModule } from './module/company.module.js';
import { UsersModule } from './module/users.module.js';
import { ConfigListsModule } from './module/config-lists.module.js';
import { CrmModule } from './module/crm.module.js';
import { ProjectsModule } from './module/projects.module.js';
import { TasksModule } from './module/tasks.module.js';
import { NotificationsModule } from './module/notifications.module.js';
import { FilesModule } from './module/files.module.js';
import { InvoicesModule } from './module/invoices.module.js';
import { IdempotencyModule } from './module/idempotency.module.js';
import { ExpensesModule } from './module/expenses.module.js';
import { HrModule } from './module/hr.module.js';
import { PayrollModule } from './module/payroll.module.js';
import { JobsModule } from './module/jobs.module.js';
import { ArticlesModule } from './module/articles.module.js';
import { DashboardsModule } from './module/dashboards.module.js';
import { ShortcutsModule } from './module/shortcuts.module.js';
import { ExportsModule } from './module/exports.module.js';
import { ImportsModule } from './module/imports.module.js';
import { PlatformModule } from './module/platform.module.js';
import { ReportsModule } from './module/reports.module.js';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true, validate: validateEnv }),
    TypeOrmModule.forRootAsync({
      useFactory: () => buildAppDataSourceOptions(process.env),
    }),
    HealthModule,
    SecurityModule,
    AuthModule,
    ProfileModule,
    AuditModule,
    CompanyModule,
    UsersModule,
    ConfigListsModule,
    CrmModule,
    ProjectsModule,
    TasksModule,
    NotificationsModule,
    FilesModule,
    InvoicesModule,
    IdempotencyModule,
    ExpensesModule,
    HrModule,
    PayrollModule,
    JobsModule,
    ArticlesModule,
    DashboardsModule,
    ShortcutsModule,
    ExportsModule,
    ImportsModule,
    PlatformModule,
    ReportsModule,
  ],
})
export class AppModule {}