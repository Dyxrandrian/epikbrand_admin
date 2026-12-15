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
import { isAuthenticated } from '@/features/auth/auth-store';
import { ForgotPasswordPage } from '@/features/auth/pages/forgot-password-page';
import { LoginPage } from '@/features/auth/pages/login-page';
import { RegisterPage } from '@/features/auth/pages/register-page';
import { SecurityPage } from '@/features/auth/pages/security-page';
import { TokenPasswordPage } from '@/features/auth/pages/token-password-page';
import { VerifyEmailPage } from '@/features/auth/pages/verify-email-page';
import { safeRedirect } from '@/features/auth/safe-redirect';
import { TemporaryShell, WelcomePage } from './temporary-shell';
import { SessionEffects } from '@/features/auth/session-gate';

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

/* ---------- Protégé ---------- */
const appRoute = createRoute({
  getParentRoute: () => rootRoute,
  id: 'app',
  beforeLoad: ({ location }) => {
    if (!isAuthenticated()) throw redirect({ to: '/login', search: { redirect: location.href } });
  },
  component: TemporaryShell, // remplacé par la vraie coque en F4
});
const homeRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/',
  component: WelcomePage,
});
const securityRoute = createRoute({
  getParentRoute: () => appRoute,
  path: '/account/security',
  component: SecurityPage,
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
  appRoute.addChildren([homeRoute, securityRoute]),
  apiCheckRoute,
]);

export const router = createRouter({ routeTree, defaultPreload: 'intent' });

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
