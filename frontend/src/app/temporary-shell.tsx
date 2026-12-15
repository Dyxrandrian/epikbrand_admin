import { Link, Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { useAuthStore } from '@/features/auth/auth-store';
import { signOut } from '@/features/auth/session';
import { Logo } from '@/components/brand/logo';

export function TemporaryShell() {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  return (
    <div className="min-h-dvh bg-background">
      <header className="flex items-center justify-between border-b border-border bg-card px-6 py-3">
        <Logo />
        <nav className="flex items-center gap-4 text-sm">
          <Link to="/" className="text-foreground hover:underline">
            {t('auth.session.home')}
          </Link>
          <Link to="/account/security" className="text-foreground hover:underline">
            {t('auth.security.title')}
          </Link>
          <span className="text-muted-foreground">{profile?.name}</span>
          <Button size="sm" variant="outline" onClick={() => void signOut()}>
            {t('auth.session.logout')}
          </Button>
        </nav>
      </header>
      <Outlet />
    </div>
  );
}

export function WelcomePage() {
  const { t } = useTranslation();
  const profile = useAuthStore((s) => s.profile);
  return (
    <div className="mx-auto max-w-3xl p-6">
      <h1 className="text-2xl font-semibold text-foreground">
        {t('auth.session.welcome', { name: profile?.name ?? '' })}
      </h1>
      <p className="mt-2 text-sm text-muted-foreground">
        {t('auth.session.role', { role: profile?.role ?? '' })}
      </p>
    </div>
  );
}
