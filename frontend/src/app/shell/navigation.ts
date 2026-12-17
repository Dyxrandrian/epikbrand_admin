import type { LinkProps } from '@tanstack/react-router';
import {
  Banknote,
  BookOpen,
  Building2,
  CalendarDays,
  CheckSquare,
  Bell,
  FileText,
  FolderOpen,
  FolderKanban,
  GraduationCap,
  History,
  Home,
  LayoutDashboard,
  ChartLine,
  ChartGantt,
  Handshake,
  UsersRound,
  UserRound,
  ListChecks,
  Receipt,
  ScrollText,
  Globe2,
  Upload,
  Users,
  UserSquare2,
  Wallet,
  type LucideIcon,
} from 'lucide-react';
import { can, type OperationKey } from '@/api/permissions';
import type { NavigationCounters } from './counters';

export type AppPath = NonNullable<LinkProps['to']>;

export interface NavItem {
  id: string;
  to: AppPath;
  /** Clé de traduction sous `nav.items`. */
  label: NavLabel;
  icon: LucideIcon;
  /** Opération du contrat dont dépend l'accès ; absente = visible par tous (R17). */
  operation?: OperationKey;
  counter?: (counters: NavigationCounters) => number | undefined;
  /** `alert` : la pastille signale un retard ou une attente de décision. */
  tone?: 'default' | 'alert';
  /** Action du catalogue de raccourcis du serveur qui mène ici (ex. `go_tasks`). */
  shortcut?: string;
}

export interface NavSection {
  id: string;
  /** Clé de traduction sous `nav.sections` ; absente pour la section d'en-tête. */
  label?: NavSectionLabel;
  items: NavItem[];
}

export type NavLabel =
  | 'home'
  | 'dashGeneral'
  | 'dashFinance'
  | 'dashProjects'
  | 'dashCrm'
  | 'dashHr'
  | 'mySpace'
  | 'notifications'
  | 'tasks'
  | 'projects'
  | 'clients'
  | 'invoices'
  | 'expenses'
  | 'leave'
  | 'trainings'
  | 'payroll'
  | 'myPayslips'
  | 'users'
  | 'articles'
  | 'company'
  | 'imports'
  | 'jobs'
  | 'audit'
  | 'platformCompanies'
  | 'security'
  | 'shortcutSettings'
  | 'profile'
  | 'orgChart'
  | 'configLists'
  | 'files';
export type NavSectionLabel =
  'dashboards' | 'work' | 'finance' | 'team' | 'knowledge' | 'admin' | 'platform';

export const NAV_SECTIONS: readonly NavSection[] = [
  {
    id: 'main',
    items: [
      { id: 'home', to: '/', label: 'home', icon: Home, shortcut: 'go_dashboard' },
      {
        id: 'notifications',
        to: '/notifications',
        label: 'notifications',
        icon: Bell,
        operation: 'GET /notifications',
        counter: (c) => c.notifications?.unread,
        shortcut: 'go_notifications',
      },
    ],
  },
  {
    id: 'dashboards',
    label: 'dashboards',
    items: [
      {
        id: 'dash-general',
        to: '/dashboards/general',
        label: 'dashGeneral',
        icon: LayoutDashboard,
        operation: 'GET /dashboards/general',
      },
      {
        id: 'dash-finance',
        to: '/dashboards/finance',
        label: 'dashFinance',
        icon: ChartLine,
        operation: 'GET /dashboards/finance',
      },
      {
        id: 'dash-projects',
        to: '/dashboards/projects',
        label: 'dashProjects',
        icon: ChartGantt,
        operation: 'GET /dashboards/projects',
      },
      {
        id: 'dash-crm',
        to: '/dashboards/crm',
        label: 'dashCrm',
        icon: Handshake,
        operation: 'GET /dashboards/crm',
      },
      {
        id: 'dash-hr',
        to: '/dashboards/hr',
        label: 'dashHr',
        icon: UsersRound,
        operation: 'GET /dashboards/hr',
      },
      {
        id: 'my-space',
        to: '/dashboards/me',
        label: 'mySpace',
        icon: UserRound,
        operation: 'GET /dashboards/me',
      },
    ],
  },
  {
    id: 'work',
    label: 'work',
    items: [
      {
        id: 'tasks',
        to: '/tasks',
        label: 'tasks',
        icon: CheckSquare,
        operation: 'GET /tasks',
        counter: (c) => c.my_tasks?.overdue || undefined,
        tone: 'alert',
        shortcut: 'go_tasks',
      },
      {
        id: 'projects',
        to: '/projects',
        label: 'projects',
        icon: FolderKanban,
        operation: 'GET /projects',
        shortcut: 'go_projects',
      },
      {
        id: 'files',
        to: '/files',
        label: 'files',
        icon: FolderOpen,
        operation: 'GET /files',
      },
      {
        id: 'clients',
        to: '/clients',
        label: 'clients',
        icon: UserSquare2,
        operation: 'GET /clients',
        shortcut: 'go_clients',
      },
    ],
  },
  {
    id: 'finance',
    label: 'finance',
    items: [
      {
        id: 'invoices',
        to: '/invoices',
        label: 'invoices',
        icon: FileText,
        operation: 'GET /invoices',
        counter: (c) => c.overdue_invoices,
        tone: 'alert',
        shortcut: 'go_invoices',
      },
      {
        id: 'expenses',
        to: '/expenses',
        label: 'expenses',
        icon: Receipt,
        operation: 'GET /expenses',
        counter: (c) => c.to_validate?.expenses,
        tone: 'alert',
        shortcut: 'go_expenses',
      },
    ],
  },
  {
    id: 'team',
    label: 'team',
    items: [
      {
        id: 'leave',
        to: '/leave',
        label: 'leave',
        icon: CalendarDays,
        operation: 'GET /leave-requests',
        counter: (c) => c.to_validate?.leave_requests,
        tone: 'alert',
        shortcut: 'go_leave',
      },
      {
        id: 'trainings',
        to: '/trainings',
        label: 'trainings',
        icon: GraduationCap,
        operation: 'GET /training-requests',
        counter: (c) => c.to_validate?.training_requests,
        tone: 'alert',
      },
      {
        id: 'payroll',
        to: '/payroll',
        label: 'payroll',
        icon: Banknote,
        operation: 'GET /payroll/summary',
      },
      {
        id: 'my-payslips',
        to: '/my-payslips',
        label: 'myPayslips',
        icon: Wallet,
        operation: 'GET /salaries/mine',
      },
      { id: 'users', to: '/users', label: 'users', icon: Users, operation: 'GET /users' },
    ],
  },
  {
    id: 'knowledge',
    label: 'knowledge',
    items: [
      {
        id: 'articles',
        to: '/articles',
        label: 'articles',
        icon: BookOpen,
        operation: 'GET /articles',
        shortcut: 'go_articles',
      },
    ],
  },
  {
    id: 'admin',
    label: 'admin',
    items: [
      {
        id: 'company',
        to: '/company',
        label: 'company',
        icon: Building2,
        operation: 'PATCH /company',
      },
      {
        id: 'config-lists',
        to: '/settings/lists',
        label: 'configLists',
        icon: ListChecks,
        operation: 'POST /labels',
      },
      {
        id: 'imports',
        to: '/imports',
        label: 'imports',
        icon: Upload,
        operation: 'GET /imports/types',
      },
      { id: 'jobs', to: '/admin/jobs', label: 'jobs', icon: History, operation: 'GET /admin/jobs' },
      { id: 'audit', to: '/audit', label: 'audit', icon: ScrollText, operation: 'GET /audit-logs' },
    ],
  },
  {
    /* Super-administrateur Tupleo uniquement (`x-platform`), hors rôles d'entreprise. */
    id: 'platform',
    label: 'platform',
    items: [
      {
        id: 'platform-companies',
        to: '/platform/companies',
        label: 'platformCompanies',
        icon: Globe2,
        operation: 'GET /platform/companies',
      },
    ],
  },
];

export function findNavItem(label: NavLabel): NavItem | undefined {
  for (const section of NAV_SECTIONS) {
    const item = section.items.find((candidate) => candidate.label === label);
    if (item) return item;
  }
  return undefined;
}

/** Sections et entrées ouvertes à ce rôle (et au super-admin) ; une section vide disparaît. */
export function navigationFor(
  role: string | null | undefined,
  platformAdmin = false,
): NavSection[] {
  return NAV_SECTIONS.map((section) => ({
    ...section,
    items: section.items.filter(
      (item) => !item.operation || can(role, item.operation, platformAdmin),
    ),
  })).filter((section) => section.items.length > 0);
}
