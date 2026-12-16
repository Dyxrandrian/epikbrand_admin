import {
  createRootRoute,
  createRoute,
  createRouter,
  lazyRouteComponent,
  Link,
  notFound,
  Outlet,
  redirect,
} from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { canCurrentUser, isAuthenticated } from '@/features/auth/auth-store';
import { ForgotPasswordPage } from '@/features/auth/pages/forgot-password-page';
import { LoginPage } from '@/features/auth/pages/login-page';
import { RegisterPage } from '@/features/auth/pages/register-page';
import { SecurityPage } from '@/features/auth/pages/security-page';
import { TokenPasswordPage } from '@/features/auth/pages/token-password-page';
import { VerifyEmailPage } from '@/features/auth/pages/verify-email-page';
import { safeRedirect } from '@/features/auth/safe-redirect';
import { SessionEffects } from '@/features/auth/session-gate';
import { AppShell } from './shell/app-shell';
import { findNavItem, type NavLabel } from './shell/navigation';
import { ModulePlaceholder, ShellNotFound } from './shell/pages';
import {
  ArticleCreatePage,
  ArticleEditPage,
  ArticlePage,
  ArticlesPage,
  validateArticlesSearch,
  validateNewArticleSearch,
} from '@/features/articles';
import { ClientPage, ClientsPage, validateClientsSearch } from '@/features/clients';
import {
  BOARD_OPERATION,
  DashboardsPage,
  HomeDashboardPage,
  TAB_BOARDS,
  validateDashboardSearch,
  type TabBoard,
} from '@/features/dashboards';
import { ShortcutsSettingsPage } from '@/features/shortcuts';
import { ImportsPage } from '@/features/imports';
import { CompanyPage } from '@/features/company';
import { FilesPage, validateFilesSearch } from '@/features/files';
import { TasksPage, validateTasksSearch } from '@/features/tasks';
import { NotificationsPage, validateNotificationsSearch } from '@/features/notifications';
import {
  InvoiceCreatePage,
  InvoiceEditPage,
  InvoicePage,
  InvoicesPage,
  validateInvoicesSearch,
  validateNewInvoiceSearch,
} from '@/features/invoices';
import {
  ExpenseCreatePage,
  ExpenseEditPage,
  ExpensePage,
  ExpensesPage,
  validateExpensesSearch,
  validateNewExpenseSearch,
} from '@/features/expenses';
import {
  MyPayslipPage,
  MyPayslipsPage,
  PayrollPage,
  SalaryPage,
  validatePayrollSearch,
} from '@/features/payroll';
import { LeavePage, LeaveRequestPage, validateLeaveSearch } from '@/features/leave';
import { TrainingPage, TrainingsPage, validateTrainingsSearch } from '@/features/trainings';
import {
  ProjectPage,
  ProjectsPage,
  validateProjectSearch,
  validateProjectsSearch,
} from '@/features/projects';
import { ConfigListsPage, validateConfigListsSearch } from '@/features/config-lists';
import { ProfilePage } from '@/features/profile';
import { DirectoryPage, UsersPage, validateUsersSearch } from '@/features/users';

const NOTICES = ['reset', 'invited', 'verified'] as const;

/* Clés facultatives : un lien vers ces pages n'a pas à fournir de paramètres de recherche. */
interface LoginSearch {
  redirect?: string;
  notice?: (typeof NOTICES)[number];
}
interface TokenSearch {
  token?: string;
}
const tokenSearch = (s: Record<string, unknown>): TokenSearch => ({
  token: typeof s.token === 'string' ? s.token : undefined,
});

function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="grid min-h-dvh place-items-center bg-background text-center">
      <div className="space-y-3">
        <h1 className="text-2xl font-semibold text-foreground">{t('auth.session.notFound')}</h1>
        <Link to="/" className="text-primary hover:underline">
          {t('auth.session.home')}
        </Link>
      </div>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: () => (
    <>
      <SessionEffects />
      <Outlet />
    </>
  ),
  notFoundComponent: NotFound,
});
/* ---------- Public ---------- */
const authShell = createRoute({
  getParentRoute: () => rootRoute,
  id: 'auth-shell',
  component: AuthLayout,
});
const guestOnly = () => {
  if (isAuthenticated()) throw redirect({ to: '/' });
};

const loginRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/login',
  validateSearch: (s: Record<string, unknown>): LoginSearch => ({
    redirect: safeRedirect(s.redirect),
    notice: NOTICES.find((n) => n === s.notice),
  }),
  beforeLoad: guestOnly,
  component: LoginPage,
});
const registerRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/register',
  beforeLoad: guestOnly,
  component: RegisterPage,
});
const forgotRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/forgot-password',
  beforeLoad: guestOnly,
  component: ForgotPasswordPage,
});

const verifyRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/verify-email',
  validateSearch: tokenSearch,
  component: function Verify() {
    return <VerifyEmailPage token={verifyRoute.useSearch().token} />;
  },
});
const resetRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/reset-password',
  validateSearch: tokenSearch,
  component: function Reset() {
    return <TokenPasswordPage mode="reset" token={resetRoute.useSearch().token} />;
  },
});
const invitationRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/accept-invitation',
  validateSearch: tokenSearch,
  component: function Invitation() {
    return <TokenPasswordPage mode="invitation" token={invitationRoute.useSearch().token} />;
  },
});

/* ---------- Développement ---------- */
const apiCheckRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/dev/api',
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: lazyRouteComponent(() => import('@/pages/api-check'), 'ApiCheckPage'),
});

const bricksCheckRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/dev/bricks',
  beforeLoad: () => {
    if (!import.meta.env.DEV) throw notFound();
  },
  component: lazyRouteComponent(() => import('@/pages/bricks-check'), 'BricksCheckPage'),
});

/* ---------- Protégé ---------- */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: ({ location }) => {
    if (!isAuthenticated()) throw redirect({ to: '/login', search: { redirect: location.href } });
  },
  component: AppShell,
  notFoundComponent: ShellNotFound,
});

/**
 * Garde d'un module : l'opération qui ouvre l'entrée du menu doit être permise au rôle (R17).
 * Sinon on répond « introuvable », comme le serveur pour ce qui n'est pas à vous (R16).
 */
const guard = (label: NavLabel) => () => {
  const operation = findNavItem(label)?.operation;
  if (operation && !canCurrentUser(operation)) throw notFound();
};

const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  staticData: { crumb: 'home' },
  validateSearch: validateDashboardSearch,
  component: HomeDashboardPage,
});
/** Premier tableau ouvert au rôle courant (l'ordre des onglets fait foi). */
const firstBoard = (): TabBoard | undefined =>
  TAB_BOARDS.find((board) => canCurrentUser(BOARD_OPERATION[board]));
const dashboardsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/dashboards',
  beforeLoad: () => {
    const board = firstBoard();
    if (!board) throw notFound();
    throw redirect({ to: `/dashboards/${board}`, replace: true });
  },
});
const boardRoute = (board: TabBoard, crumb: NavLabel) =>
  createRoute({
    getParentRoute: () => appRoute,
    path: `/dashboards/${board}` as const,
    staticData: { crumb },
    validateSearch: validateDashboardSearch,
    // Un tableau non ouvert au rôle n'existe pas pour lui (R17) : jamais d'écran vide ou de 403.
    beforeLoad: guard(crumb),
    component: () => <DashboardsPage board={board} />,
  });
const dashGeneralRoute = boardRoute('general', 'dashGeneral');
const dashFinanceRoute = boardRoute('finance', 'dashFinance');
const dashProjectsRoute = boardRoute('projects', 'dashProjects');
const dashCrmRoute = boardRoute('crm', 'dashCrm');
const dashHrRoute = boardRoute('hr', 'dashHr');
const mySpaceRoute = boardRoute('me', 'mySpace');
const profileRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/profile',
  staticData: { crumb: 'profile' },
  component: ProfilePage,
});
const shortcutSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/shortcuts',
  staticData: { crumb: 'shortcutSettings' },
  component: ShortcutsSettingsPage,
});
const securityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/security',
  staticData: { crumb: 'security' },
  component: SecurityPage,
});

/* Modules à venir : une page d'attente par entrée du menu, remplacée étape par étape (F6 à F20). */
const notificationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/notifications',
  staticData: { crumb: 'notifications' },
  validateSearch: validateNotificationsSearch,
  beforeLoad: guard('notifications'),
  component: NotificationsPage,
});
const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tasks',
  staticData: { crumb: 'tasks' },
  validateSearch: validateTasksSearch,
  beforeLoad: guard('tasks'),
  component: TasksPage,
});
/** Lien d'une notification ou d'un e-mail (`/tasks/<id>`) : la tâche s'ouvre dans le panneau. */
const taskRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tasks/$taskId',
  staticData: { crumb: 'tasks' },
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/tasks', search: { task: params.taskId }, replace: true });
  },
});
const projectsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects',
  staticData: { crumb: 'projects' },
  validateSearch: validateProjectsSearch,
  beforeLoad: guard('projects'),
  component: ProjectsPage,
});
const projectRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId',
  staticData: { crumb: 'projects' },
  validateSearch: validateProjectSearch,
  beforeLoad: guard('projects'),
  component: ProjectPage,
});
const clientsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/clients',
  staticData: { crumb: 'clients' },
  validateSearch: validateClientsSearch,
  beforeLoad: guard('clients'),
  component: ClientsPage,
});
const filesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/files',
  staticData: { crumb: 'files' },
  validateSearch: validateFilesSearch,
  beforeLoad: guard('files'),
  component: FilesPage,
});
const clientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/clients/$clientId',
  staticData: { crumb: 'clients' },
  beforeLoad: guard('clients'),
  component: ClientPage,
});
const invoicesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  validateSearch: validateInvoicesSearch,
  component: InvoicesPage,
});
const newInvoiceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/new',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  validateSearch: validateNewInvoiceSearch,
  component: InvoiceCreatePage,
});
const invoiceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/$invoiceId',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  component: InvoicePage,
});
const invoiceEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/$invoiceId/edit',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  component: InvoiceEditPage,
});
const expensesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  validateSearch: validateExpensesSearch,
  component: ExpensesPage,
});
const newExpenseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/new',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  validateSearch: validateNewExpenseSearch,
  component: ExpenseCreatePage,
});
const expenseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/$expenseId',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  component: ExpensePage,
});
const expenseEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/$expenseId/edit',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  component: ExpenseEditPage,
});
const leaveRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave',
  staticData: { crumb: 'leave' },
  beforeLoad: guard('leave'),
  validateSearch: validateLeaveSearch,
  component: LeavePage,
});
const leaveRequestRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave/$requestId',
  staticData: { crumb: 'leave' },
  beforeLoad: guard('leave'),
  component: LeaveRequestPage,
});
const trainingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/trainings',
  staticData: { crumb: 'trainings' },
  beforeLoad: guard('trainings'),
  validateSearch: validateTrainingsSearch,
  component: TrainingsPage,
});
const trainingRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/trainings/$requestId',
  staticData: { crumb: 'trainings' },
  beforeLoad: guard('trainings'),
  component: TrainingPage,
});
/* Les notifications du serveur pointent vers les chemins de l'API (/leave-requests/<id>…). */
const leaveRequestsAlias = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave-requests',
  beforeLoad: () => {
    throw redirect({ to: '/leave', replace: true });
  },
});
const leaveRequestAlias = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave-requests/$requestId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/leave/$requestId', params, replace: true });
  },
});
const trainingRequestsAlias = createRoute({
  getParentRoute: () => appRoute,
  path: '/training-requests',
  beforeLoad: () => {
    throw redirect({ to: '/trainings', replace: true });
  },
});
const trainingRequestAlias = createRoute({
  getParentRoute: () => appRoute,
  path: '/training-requests/$requestId',
  beforeLoad: ({ params }) => {
    throw redirect({ to: '/trainings/$requestId', params, replace: true });
  },
});
const payrollRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/payroll',
  staticData: { crumb: 'payroll' },
  beforeLoad: guard('payroll'),
  validateSearch: validatePayrollSearch,
  component: PayrollPage,
});
const salaryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/payroll/$salaryId',
  staticData: { crumb: 'payroll' },
  beforeLoad: guard('payroll'),
  component: SalaryPage,
});
const myPayslipsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/my-payslips',
  staticData: { crumb: 'myPayslips' },
  beforeLoad: guard('myPayslips'),
  component: MyPayslipsPage,
});
const myPayslipRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/my-payslips/$salaryId',
  staticData: { crumb: 'myPayslips' },
  beforeLoad: guard('myPayslips'),
  component: MyPayslipPage,
});
const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/users',
  staticData: { crumb: 'users' },
  validateSearch: validateUsersSearch,
  beforeLoad: guard('users'),
  component: UsersPage,
});
/* L'organigramme est ouvert à tous les rôles (GET /users/directory). */
const directoryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/users/directory',
  staticData: { crumb: 'orgChart' },
  beforeLoad: guard('users'),
  component: DirectoryPage,
});
const configListsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/lists',
  staticData: { crumb: 'configLists' },
  validateSearch: validateConfigListsSearch,
  beforeLoad: guard('configLists'),
  component: ConfigListsPage,
});
const articlesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  validateSearch: validateArticlesSearch,
  component: ArticlesPage,
});
const newArticleRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/new',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  validateSearch: validateNewArticleSearch,
  component: ArticleCreatePage,
});
const articleRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/$articleId',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  component: ArticlePage,
});
const articleEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/$articleId/edit',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  component: ArticleEditPage,
});
const companyRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/company',
  staticData: { crumb: 'company' },
  beforeLoad: guard('company'),
  component: CompanyPage,
});
const importsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/imports',
  staticData: { crumb: 'imports' },
  beforeLoad: guard('imports'),
  component: ImportsPage,
});
const jobsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/admin/jobs',
  staticData: { crumb: 'jobs' },
  beforeLoad: guard('jobs'),
  component: ModulePlaceholder,
});
const auditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/audit',
  staticData: { crumb: 'audit' },
  beforeLoad: guard('audit'),
  component: ModulePlaceholder,
});

const routeTree = rootRoute.addChildren([
  authShell.addChildren([
    loginRoute,
    registerRoute,
    forgotRoute,
    verifyRoute,
    resetRoute,
    invitationRoute,
  ]),
  appRoute.addChildren([
    dashboardsRoute,
    dashGeneralRoute,
    dashFinanceRoute,
    dashProjectsRoute,
    dashCrmRoute,
    dashHrRoute,
    mySpaceRoute,
    homeRoute,
    profileRoute,
    securityRoute,
    shortcutSettingsRoute,
    notificationsRoute,
    tasksRoute,
    taskRoute,
    projectsRoute,
    projectRoute,
    clientsRoute,
    clientRoute,
    filesRoute,
    invoicesRoute,
    newInvoiceRoute,
    invoiceRoute,
    invoiceEditRoute,
    expensesRoute,
    newExpenseRoute,
    expenseRoute,
    expenseEditRoute,
    leaveRoute,
    leaveRequestRoute,
    leaveRequestsAlias,
    leaveRequestAlias,
    trainingsRoute,
    trainingRoute,
    trainingRequestsAlias,
    trainingRequestAlias,
    payrollRoute,
    salaryRoute,
    myPayslipsRoute,
    myPayslipRoute,
    usersRoute,
    directoryRoute,
    articlesRoute,
    newArticleRoute,
    articleRoute,
    articleEditRoute,
    companyRoute,
    configListsRoute,
    importsRoute,
    jobsRoute,
    auditRoute,
    bricksCheckRoute,
  ]),
  apiCheckRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** Libellé de la route dans le fil d'Ariane (clé sous `nav.items`). */
    crumb?: NavLabel;
  }
}
