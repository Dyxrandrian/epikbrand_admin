import { Building2, LineChart, ShieldCheck } from 'lucide-react';
import { Outlet } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { StatusPageLink } from '@/components/status-page-link';
import { BrandMark, brandTitle, PoweredBy, useBranding } from '@/features/workspace';

export function AuthLayout() {
  const { t } = useTranslation();
  const branding = useBranding();
  const points = [
    { icon: Building2, text: t('auth.brand.p1') },
    { icon: LineChart, text: t('auth.brand.p2') },
    { icon: ShieldCheck, text: t('auth.brand.p3') },
  ];
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <aside className="hidden flex-col justify-between bg-[var(--brand-panel,var(--brand-green))] p-12 text-[var(--brand-panel-foreground,#F4F6F9)] lg:flex">
        <p className="text-2xl font-semibold tracking-tight">
          {branding ? brandTitle(branding) : 'Tupleo'}
        </p>
        <div className="space-y-8">
          <h2 className="max-w-md text-3xl leading-tight font-semibold text-current">
            {t('auth.brand.tagline')}
          </h2>
          <ul className="space-y-4">
            {points.map(({ icon: Icon, text }) => (
              <li key={text} className="flex items-start gap-3 text-sm">
                <Icon className="mt-0.5 size-5 shrink-0" aria-hidden />
                <span>{text}</span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs opacity-90">
          {branding ? t('workspace.poweredByTupleo') : t('auth.brand.footer')}
        </p>
      </aside>
      <main className="flex items-center justify-center bg-background px-4 py-10">
        <div className="w-full max-w-[400px] space-y-8">
          <BrandMark className="h-8 w-auto" />
          {branding?.status === 'suspended' ? (
            <FormAlert>{t('workspace.suspended')}</FormAlert>
          ) : null}
          <Outlet />
          <div className="flex flex-col items-center gap-2">
            <PoweredBy />
            <StatusPageLink />
          </div>
        </div>
      </main>
    </div>
  );
}

interface AuthCardProps {
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
}

export function AuthCard({ title, subtitle, children, footer }: AuthCardProps) {
  return (
    <section className="space-y-6">
      <header className="space-y-1.5">
        <h1 className="text-[22px] font-semibold text-foreground">{title}</h1>
        {subtitle ? <p className="text-sm text-muted-foreground">{subtitle}</p> : null}
      </header>
      {children}
      {footer ? <div className="text-center text-sm text-muted-foreground">{footer}</div> : null}
    </section>
  );
}

export function FormAlert({ children }: { children: React.ReactNode }) {
  return (
    <div
      role="alert"
      className="rounded-md border border-destructive/30 bg-destructive/10 px-3 py-2 text-sm text-destructive"
    >
      {children}
    </div>
  );
}

export function Notice({ children }: { children: React.ReactNode }) {
  return (
    <output className="block rounded-md border border-border bg-card px-3 py-2 text-sm text-foreground">
      {children}
    </output>
  );
}
