import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { ImportsController } from '../controller/imports/imports.controller.js';
import { ImportDraft } from '../entities/import-draft.entity.js';
import { ImportDraftRepository } from '../repository/import-draft.repository.js';
import { ClientsImportHandler } from '../services/imports/handlers/clients.handler.js';
import { ExpensesImportHandler } from '../services/imports/handlers/expenses.handler.js';
import { ProjectsImportHandler } from '../services/imports/handlers/projects.handler.js';
import { TasksImportHandler } from '../services/imports/handlers/tasks.handler.js';
import { UsersImportHandler } from '../services/imports/handlers/users.handler.js';
import { ImportRegistry } from '../services/imports/import-registry.js';
import { ImportService } from '../services/imports/import.service.js';
import { AuthModule } from './auth.module.js';
import { CompanyModule } from './company.module.js';
import { MailModule } from './mail.module.js';

@Module({
  imports: [TypeOrmModule.forFeature([ImportDraft]), CompanyModule, AuthModule, MailModule],
  controllers: [ImportsController],
  providers: [
    ImportDraftRepository,
    ClientsImportHandler,
    ProjectsImportHandler,
    TasksImportHandler,
    ExpensesImportHandler,
    UsersImportHandler,
    ImportRegistry,
    ImportService,
  ],
})
export class ImportsModule {}