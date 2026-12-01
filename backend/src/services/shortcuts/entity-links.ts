import type { SearchType, ShortcutEntityType } from '../../enums/shortcut.enums.js';
import {
  articleLink,
  expenseLink,
  invoiceLink,
  projectLink,
  taskLink,
} from '../notifications/notification-templates.js';

export function entityLink(type: ShortcutEntityType | SearchType, id: string): string {
  switch (type) {
    case 'project': return projectLink(id);
    case 'client': return `/clients/${id}`;
    case 'task': return taskLink(id);
    case 'article': return articleLink(id);
    case 'invoice': return invoiceLink(id);
    case 'expense': return expenseLink(id);
    case 'user': return `/users/${id}`;
    case 'file': return `/files/${id}`;
    case 'dashboard': return '/dashboards';
  }
}