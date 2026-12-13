import { Injectable } from '@nestjs/common';
import type { ImportType } from '../../enums/import.enums.js';
import { ClientsImportHandler } from './handlers/clients.handler.js';
import { ExpensesImportHandler } from './handlers/expenses.handler.js';
import { ProjectsImportHandler } from './handlers/projects.handler.js';
import { TasksImportHandler } from './handlers/tasks.handler.js';
import { UsersImportHandler } from './handlers/users.handler.js';
import type { ImportHandler } from './import-types.js';

@Injectable()
export class ImportRegistry {
  private readonly handlers: ImportHandler[];

  constructor(
    clients: ClientsImportHandler,
    projects: ProjectsImportHandler,
    tasks: TasksImportHandler,
    expenses: ExpensesImportHandler,
    users: UsersImportHandler,
  ) {
    // Ordre conseillé : les clients avant les projets, les utilisateurs avant les tâches
    this.handlers = [clients, projects, tasks, expenses, users];
  }

  all(): ImportHandler[] {
    return this.handlers;
  }

  get(type: ImportType): ImportHandler {
    return this.handlers.find((handler) => handler.type === type) as ImportHandler;
  }
}