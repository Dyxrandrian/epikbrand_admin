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
import { HomePage, ModulePlaceholder, ShellNotFound } from './shell/pages';
import { ClientPage, ClientsPage, validateClientsSearch } from '@/features/clients';
import { CompanyPage } from '@/features/company';
import { FilesPage, validateFilesSearch } from '@/features/files';
import { TasksPage, validateTasksSearch } from '@/features/tasks';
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
  component: HomePage,
});
const profileRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/profile',
  staticData: { crumb: 'profile' },
  component: ProfilePage,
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
  beforeLoad: guard('notifications'),
  component: ModulePlaceholder,
});
const tasksRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/tasks',
  staticData: { crumb: 'tasks' },
  validateSearch: validateTasksSearch,
  beforeLoad: guard('tasks'),
  component: TasksPage,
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
  component: ModulePlaceholder,
});
const expensesRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/expenses',
  staticData: { crumb: 'expenses' },
  beforeLoad: guard('expenses'),
  component: ModulePlaceholder,
});
const leaveRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/leave',
  staticData: { crumb: 'leave' },
  beforeLoad: guard('leave'),
  component: ModulePlaceholder,
});
const trainingsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/trainings',
  staticData: { crumb: 'trainings' },
  beforeLoad: guard('trainings'),
  component: ModulePlaceholder,
});
const payrollRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/payroll',
  staticData: { crumb: 'payroll' },
  beforeLoad: guard('payroll'),
  component: ModulePlaceholder,
});
const myPayslipsRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/my-payslips',
  staticData: { crumb: 'myPayslips' },
  beforeLoad: guard('myPayslips'),
  component: ModulePlaceholder,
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
  component: ModulePlaceholder,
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
  component: ModulePlaceholder,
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
    homeRoute,
    profileRoute,
    securityRoute,
    notificationsRoute,
    tasksRoute,
    projectsRoute,
    projectRoute,
    clientsRoute,
    clientRoute,
    filesRoute,
    invoicesRoute,
    expensesRoute,
    leaveRoute,
    trainingsRoute,
    payrollRoute,
    myPayslipsRoute,
    usersRoute,
    directoryRoute,
    articlesRoute,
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
