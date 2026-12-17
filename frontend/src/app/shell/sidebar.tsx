import { Fragment } from 'react';
import { Link } from '@tanstack/react-router';
import { PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { BrandMark, PoweredBy } from '@/features/workspace';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { useAuthStore } from '@/features/auth';
import { FavoritesNav } from '@/features/shortcuts';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import { useNavigationCounters, type NavigationCounters } from './counters';
import { navigationFor, type NavItem } from './navigation';
import { useShellUi } from './ui-store';

function badgeText(value: number): string {
  return value > 99 ? '99+' : formatNumber(value);
}

interface NavLinkProps {
  item: NavItem;
  counters: NavigationCounters | undefined;
  collapsed: boolean;
  onNavigate?: () => void;
}

function NavLink({ item, counters, collapsed, onNavigate }: NavLinkProps) {
  const { t } = useTranslation();
  const label = t(`nav.items.${item.label}` as const);
  const count = counters && item.counter ? (item.counter(counters) ?? 0) : 0;
  const Icon = item.icon;

  const link = (
    <Link
      to={item.to}
      activeOptions={{ exact: item.to === '/' }}
      onClick={onNavigate}
      aria-label={
        collapsed ? (count > 0 ? t('nav.withCount', { label, count }) : label) : undefined
      }
      className={cn(
        'group/nav relative flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground/80 outline-none transition-colors',
        'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring',
        'data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground',
        collapsed && 'justify-center px-0',
      )}
    >
      <Icon className="size-4 shrink-0" aria-hidden />
      {collapsed ? (
        count > 0 ? (
          <span
            aria-hidden
            className={cn(
              'absolute top-1 right-1.5 size-2 rounded-full',
              item.tone === 'alert' ? 'bg-destructive' : 'bg-primary',
            )}
          />
        ) : null
      ) : (
        <>
          <span className="truncate">{label}</span>
          {count > 0 ? ' ' : null}
          {count > 0 ? (
            <Badge
              variant={item.tone === 'alert' ? 'destructive' : 'secondary'}
              className="ml-auto h-5 min-w-5 px-1.5 tabular-nums"
            >
              {badgeText(count)}
            </Badge>
          ) : null}
        </>
      )}
    </Link>
  );

  if (!collapsed) return link;
  return (
    <Tooltip>
      <TooltipTrigger asChild>{link}</TooltipTrigger>
      <TooltipContent side="right">
        {count > 0 ? `${label} (${badgeText(count)})` : label}
      </TooltipContent>
    </Tooltip>
  );
}

/** Le contenu du menu, partagé entre la barre latérale (ordinateur) et le tiroir (téléphone). */
function SidebarNav({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const { t } = useTranslation();
  const role = useAuthStore((s) => s.profile?.role);
  const platformAdmin = useAuthStore((s) => s.profile?.is_platform_admin === true);
  const { data: counters } = useNavigationCounters();
  const sections = navigationFor(role, platformAdmin);

  return (
    <nav aria-label={t('nav.mainLabel')} className="flex-1 space-y-4 overflow-y-auto px-2 py-3">
      {sections.map((section, index) => (
        <Fragment key={section.id}>
          <div className="space-y-0.5">
            {section.label && !collapsed ? (
              <p className="px-2 pb-1 text-xs font-medium text-sidebar-foreground/75">
                {t(`nav.sections.${section.label}` as const)}
              </p>
            ) : null}
            {section.label && collapsed ? (
              <div className="mx-2 mb-1 border-t border-sidebar-border" />
            ) : null}
            <ul className="space-y-0.5">
              {section.items.map((item) => (
                <li key={item.id}>
                  <NavLink
                    item={item}
                    counters={counters}
                    collapsed={collapsed}
                    onNavigate={onNavigate}
                  />
                </li>
              ))}
            </ul>
          </div>
          {/* Favoris juste après l'accueil : l'accès le plus court à ce qui revient souvent. */}
          {index === 0 ? <FavoritesNav collapsed={collapsed} onNavigate={onNavigate} /> : null}
        </Fragment>
      ))}
    </nav>
  );
}

/** Barre latérale repliable, visible à partir de la tablette en paysage. */
export function Sidebar() {
  const { t } = useTranslation();
  const collapsed = useShellUi((s) => s.sidebarCollapsed);
  const toggleSidebar = useShellUi((s) => s.toggleSidebar);
  const toggleLabel = collapsed ? t('nav.expand') : t('nav.collapse');

  return (
    <aside
      className={cn(
        'sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar text-sidebar-foreground transition-[width] duration-200 md:flex',
        collapsed ? 'w-14' : 'w-60',
      )}
    >
      <div className={cn('flex h-12 items-center px-3', collapsed && 'justify-center px-0')}>
        <Link
          to="/"
          aria-label={t('nav.items.home')}
          className="rounded-md outline-none focus-visible:ring-2 focus-visible:ring-sidebar-ring"
        >
          {collapsed ? <BrandMark variant="icon" /> : <BrandMark tone="sidebar" />}
        </Link>
      </div>
      <SidebarNav collapsed={collapsed} />
      {collapsed ? null : <PoweredBy className="px-3 pb-2 text-sidebar-foreground/60" />}
      <div className={cn('border-t border-sidebar-border p-2', collapsed && 'flex justify-center')}>
        <Button
          variant="ghost"
          size={collapsed ? 'icon-sm' : 'sm'}
          className={cn(!collapsed && 'w-full justify-start text-sidebar-foreground/70')}
          aria-label={toggleLabel}
          aria-expanded={!collapsed}
          onClick={toggleSidebar}
        >
          {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
          {collapsed ? null : toggleLabel}
        </Button>
      </div>
    </aside>
  );
}

/** Même menu dans un tiroir pour le téléphone et la tablette en portrait (R33). */
export function MobileSidebar() {
  const { t } = useTranslation();
  const open = useShellUi((s) => s.mobileNavOpen);
  const setOpen = useShellUi((s) => s.setMobileNavOpen);

  return (
    <Sheet open={open} onOpenChange={setOpen}>
      <SheetContent
        side="left"
        className="flex w-72 flex-col gap-0 bg-sidebar p-0 text-sidebar-foreground"
      >
        <SheetHeader className="h-12 justify-center px-3">
          <SheetTitle>
            <BrandMark tone="sidebar" />
          </SheetTitle>
          <SheetDescription className="sr-only">{t('nav.mainLabel')}</SheetDescription>
        </SheetHeader>
        <SidebarNav collapsed={false} onNavigate={() => setOpen(false)} />
      </SheetContent>
    </Sheet>
  );
}
