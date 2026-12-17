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
import { BrandMark } from '@/features/workspace';
import { RouteError } from '@/components/route-error';
import { LoadingState } from '@/components/states/loading-state';
import { AuthLayout } from '@/features/auth/components/auth-layout';
import { canCurrentUser, isAuthenticated } from '@/features/auth/auth-store';
import { ForgotPasswordPage } from '@/features/auth/pages/forgot-password-page';
import { LoginPage } from '@/features/auth/pages/login-page';
import { RegisterPage } from '@/features/auth/pages/register-page';
import { TokenPasswordPage } from '@/features/auth/pages/token-password-page';
import { VerifyEmailPage } from '@/features/auth/pages/verify-email-page';
import { ConfirmEmailChangePage } from '@/features/auth/pages/confirm-email-change-page';
import { safeRedirect } from '@/features/auth/safe-redirect';
import { SessionEffects } from '@/features/auth/session-gate';
import { AppShell } from './shell/app-shell';
import { findNavItem, type NavLabel } from './shell/navigation';
import { ShellNotFound } from './shell/pages';
import { validateArticlesSearch, validateNewArticleSearch } from '@/features/articles';
import { validateClientsSearch } from '@/features/clients';
import {
  BOARD_OPERATION,
  TAB_BOARDS,
  validateDashboardSearch,
  type TabBoard,
} from '@/features/dashboards';

import { validateAuditSearch } from '@/features/admin';
import { validateCompaniesSearch } from '@/features/platform';

import { validateFilesSearch } from '@/features/files';
import { validateTasksSearch } from '@/features/tasks';
import { validateNotificationsSearch } from '@/features/notifications';
import { validateInvoicesSearch, validateNewInvoiceSearch } from '@/features/invoices';
import { validateExpensesSearch, validateNewExpenseSearch } from '@/features/expenses';
import { validatePayrollSearch } from '@/features/payroll';
import { validateLeaveSearch } from '@/features/leave';
import { validateTrainingsSearch } from '@/features/trainings';
import { validateProjectSearch, validateProjectsSearch } from '@/features/projects';
import { validateConfigListsSearch } from '@/features/config-lists';

import { validateUsersSearch } from '@/features/users';

const NOTICES = ['reset', 'invited', 'verified', 'emailChanged'] as const;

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
    <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-background p-6 text-center">
      <BrandMark className="h-10 w-auto" />
      <h1 className="text-xl font-semibold">{t('shell.notFoundTitle')}</h1>
      <p className="max-w-md text-sm text-muted-foreground">{t('shell.notFound')}</p>
      <Link to="/" className="text-sm font-medium text-primary underline-offset-4 hover:underline">
        {t('shell.backHome')}
      </Link>
    </main>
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
const DashboardsPage = lazyRouteComponent(
  () => import('@/features/dashboards/pages'),
  'DashboardsPage',
);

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
const confirmEmailChangeRoute = createRoute({
  getParentRoute: () => authShell,
  path: '/confirm-email-change',
  validateSearch: tokenSearch,
  component: function ConfirmEmailChange() {
    return <ConfirmEmailChangePage token={confirmEmailChangeRoute.useSearch().token} />;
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
  component: lazyRouteComponent(() => import('@/features/dashboards/pages'), 'HomeDashboardPage'),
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
  component: lazyRouteComponent(() => import('@/features/profile/pages'), 'ProfilePage'),
});
const shortcutSettingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/shortcuts',
  staticData: { crumb: 'shortcutSettings' },
  component: lazyRouteComponent(
    () => import('@/features/shortcuts/pages'),
    'ShortcutsSettingsPage',
  ),
});
const securityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/security',
  staticData: { crumb: 'security' },
  component: lazyRouteComponent(
    () => import('@/features/auth/pages/security-page'),
    'SecurityPage',
  ),
});

/* Modules de l'application. */
const notificationsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/notifications',
  staticData: { crumb: 'notifications' },
  validateSearch: validateNotificationsSearch,
  beforeLoad: guard('notifications'),
  component: lazyRouteComponent(
    () => import('@/features/notifications/pages'),
    'NotificationsPage',
  ),
});
const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tasks',
  staticData: { crumb: 'tasks' },
  validateSearch: validateTasksSearch,
  beforeLoad: guard('tasks'),
  component: lazyRouteComponent(() => import('@/features/tasks/pages'), 'TasksPage'),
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
  component: lazyRouteComponent(() => import('@/features/projects/pages'), 'ProjectsPage'),
});
const projectRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/projects/$projectId',
  staticData: { crumb: 'projects' },
  validateSearch: validateProjectSearch,
  beforeLoad: guard('projects'),
  component: lazyRouteComponent(() => import('@/features/projects/pages'), 'ProjectPage'),
});
const clientsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/clients',
  staticData: { crumb: 'clients' },
  validateSearch: validateClientsSearch,
  beforeLoad: guard('clients'),
  component: lazyRouteComponent(() => import('@/features/clients/pages'), 'ClientsPage'),
});
const filesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/files',
  staticData: { crumb: 'files' },
  validateSearch: validateFilesSearch,
  beforeLoad: guard('files'),
  component: lazyRouteComponent(() => import('@/features/files/pages'), 'FilesPage'),
});
const clientRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/clients/$clientId',
  staticData: { crumb: 'clients' },
  beforeLoad: guard('clients'),
  component: lazyRouteComponent(() => import('@/features/clients/pages'), 'ClientPage'),
});
const invoicesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  validateSearch: validateInvoicesSearch,
  component: lazyRouteComponent(() => import('@/features/invoices/pages'), 'InvoicesPage'),
});
const newInvoiceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/new',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  validateSearch: validateNewInvoiceSearch,
  component: lazyRouteComponent(() => import('@/features/invoices/pages'), 'InvoiceCreatePage'),
});
const invoiceRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/$invoiceId',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  component: lazyRouteComponent(() => import('@/features/invoices/pages'), 'InvoicePage'),
});
const invoiceEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/invoices/$invoiceId/edit',
  staticData: { crumb: 'invoices' },
  beforeLoad: guard('invoices'),
  component: lazyRouteComponent(() => import('@/features/invoices/pages'), 'InvoiceEditPage'),
});
const expensesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  validateSearch: validateExpensesSearch,
  component: lazyRouteComponent(() => import('@/features/expenses/pages'), 'ExpensesPage'),
});
const newExpenseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/new',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  validateSearch: validateNewExpenseSearch,
  component: lazyRouteComponent(() => import('@/features/expenses/pages'), 'ExpenseCreatePage'),
});
const expenseRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/$expenseId',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  component: lazyRouteComponent(() => import('@/features/expenses/pages'), 'ExpensePage'),
});
const expenseEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses/$expenseId/edit',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  component: lazyRouteComponent(() => import('@/features/expenses/pages'), 'ExpenseEditPage'),
});
const leaveRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave',
  staticData: { crumb: 'leave' },
  beforeLoad: guard('leave'),
  validateSearch: validateLeaveSearch,
  component: lazyRouteComponent(() => import('@/features/leave/pages'), 'LeavePage'),
});
const leaveRequestRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave/$requestId',
  staticData: { crumb: 'leave' },
  beforeLoad: guard('leave'),
  component: lazyRouteComponent(() => import('@/features/leave/pages'), 'LeaveRequestPage'),
});
const trainingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/trainings',
  staticData: { crumb: 'trainings' },
  beforeLoad: guard('trainings'),
  validateSearch: validateTrainingsSearch,
  component: lazyRouteComponent(() => import('@/features/trainings/pages'), 'TrainingsPage'),
});
const trainingRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/trainings/$requestId',
  staticData: { crumb: 'trainings' },
  beforeLoad: guard('trainings'),
  component: lazyRouteComponent(() => import('@/features/trainings/pages'), 'TrainingPage'),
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
  component: lazyRouteComponent(() => import('@/features/payroll/pages'), 'PayrollPage'),
});
const salaryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/payroll/$salaryId',
  staticData: { crumb: 'payroll' },
  beforeLoad: guard('payroll'),
  component: lazyRouteComponent(() => import('@/features/payroll/pages'), 'SalaryPage'),
});
const myPayslipsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/my-payslips',
  staticData: { crumb: 'myPayslips' },
  beforeLoad: guard('myPayslips'),
  component: lazyRouteComponent(() => import('@/features/payroll/pages'), 'MyPayslipsPage'),
});
const myPayslipRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/my-payslips/$salaryId',
  staticData: { crumb: 'myPayslips' },
  beforeLoad: guard('myPayslips'),
  component: lazyRouteComponent(() => import('@/features/payroll/pages'), 'MyPayslipPage'),
});
const usersRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/users',
  staticData: { crumb: 'users' },
  validateSearch: validateUsersSearch,
  beforeLoad: guard('users'),
  component: lazyRouteComponent(() => import('@/features/users/pages'), 'UsersPage'),
});
/* L'organigramme est ouvert à tous les rôles (GET /users/directory). */
const directoryRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/users/directory',
  staticData: { crumb: 'orgChart' },
  beforeLoad: guard('users'),
  component: lazyRouteComponent(() => import('@/features/users/pages'), 'DirectoryPage'),
});
const configListsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/settings/lists',
  staticData: { crumb: 'configLists' },
  validateSearch: validateConfigListsSearch,
  beforeLoad: guard('configLists'),
  component: lazyRouteComponent(() => import('@/features/config-lists/pages'), 'ConfigListsPage'),
});
const articlesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  validateSearch: validateArticlesSearch,
  component: lazyRouteComponent(() => import('@/features/articles/pages'), 'ArticlesPage'),
});
const newArticleRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/new',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  validateSearch: validateNewArticleSearch,
  component: lazyRouteComponent(() => import('@/features/articles/pages'), 'ArticleCreatePage'),
});
const articleRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/$articleId',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  component: lazyRouteComponent(() => import('@/features/articles/pages'), 'ArticlePage'),
});
const articleEditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/articles/$articleId/edit',
  staticData: { crumb: 'articles' },
  beforeLoad: guard('articles'),
  component: lazyRouteComponent(() => import('@/features/articles/pages'), 'ArticleEditPage'),
});
const companyRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/company',
  staticData: { crumb: 'company' },
  beforeLoad: guard('company'),
  component: lazyRouteComponent(() => import('@/features/company/pages'), 'CompanyPage'),
});
const importsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/imports',
  staticData: { crumb: 'imports' },
  beforeLoad: guard('imports'),
  component: lazyRouteComponent(() => import('@/features/imports/pages'), 'ImportsPage'),
});
const jobsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/admin/jobs',
  staticData: { crumb: 'jobs' },
  beforeLoad: guard('jobs'),
  component: lazyRouteComponent(() => import('@/features/admin/pages'), 'JobsPage'),
});
const platformCompaniesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/platform/companies',
  staticData: { crumb: 'platformCompanies' },
  validateSearch: validateCompaniesSearch,
  beforeLoad: guard('platformCompanies'),
  component: lazyRouteComponent(() => import('@/features/platform/pages'), 'CompaniesPage'),
});
const auditRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/audit',
  staticData: { crumb: 'audit' },
  validateSearch: validateAuditSearch,
  beforeLoad: guard('audit'),
  component: lazyRouteComponent(() => import('@/features/admin/pages'), 'AuditPage'),
});

const routeTree = rootRoute.addChildren([
  authShell.addChildren([
    loginRoute,
    registerRoute,
    forgotRoute,
    verifyRoute,
    confirmEmailChangeRoute,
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
    platformCompaniesRoute,
    jobsRoute,
    auditRoute,
    bricksCheckRoute,
  ]),
  apiCheckRoute,
]);

/** Page en cours de chargement (morceau téléchargé à la demande) : squelette après 1 s seulement. */
function RoutePending() {
  return (
    <div className="p-6">
      <LoadingState rows={6} />
    </div>
  );
}

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
  defaultPendingComponent: RoutePending,
  defaultErrorComponent: RouteError,
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
  interface StaticDataRouteOption {
    /** Libellé de la route dans le fil d'Ariane (clé sous `nav.items`). */
    crumb?: NavLabel;
  }
}
