import { Menu, Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { ThemeToggle } from '@/components/theme-toggle';
import { Button } from '@/components/ui/button';
import { useCan } from '@/features/auth';
import { NotificationBell } from '@/features/notifications';
import { Breadcrumbs } from './breadcrumbs';
import { displayKeys, useShortcuts } from './shortcuts';
import { useShellUi } from './ui-store';
import { UserMenu } from './user-menu';

function SearchButton() {
  const { t } = useTranslation();
  const setPaletteOpen = useShellUi((s) => s.setPaletteOpen);
  const { data: shortcuts } = useShortcuts();
  const keys = shortcuts?.find((s) => s.action === 'open_search')?.keys;

  return (
    <Button
      variant="outline"
      size="sm"
      className="w-9 justify-start px-0 text-muted-foreground sm:w-56 sm:px-2.5"
      onClick={() => setPaletteOpen(true)}
    >
      <Search className="mx-auto sm:mx-0" />
      <span className="sr-only sm:not-sr-only sm:flex-1 sm:text-left">{t('shell.search')}</span>
      {keys ? (
        <kbd
          aria-hidden="true"
          className="hidden rounded border border-border bg-muted px-1.5 font-sans text-[0.7rem] sm:inline"
        >
          {displayKeys(keys)
            .map((press) => press.join(''))
            .join(' ')}
        </kbd>
      ) : null}
    </Button>
  );
}

export function Topbar() {
  const { t } = useTranslation();
  const setMobileNavOpen = useShellUi((s) => s.setMobileNavOpen);
  const canSeeNotifications = useCan('GET /notifications');

  return (
    <header className="sticky top-0 z-30 flex h-12 shrink-0 items-center gap-2 border-b border-border bg-background/95 px-3 backdrop-blur sm:px-4">
      <Button
        variant="ghost"
        size="icon"
        className="md:hidden"
        aria-label={t('nav.openMenu')}
        onClick={() => setMobileNavOpen(true)}
      >
        <Menu />
      </Button>
      <Breadcrumbs />
      <div className="ml-auto flex items-center gap-1">
        <SearchButton />
        {canSeeNotifications ? <NotificationBell /> : null}
        <ThemeToggle />
        <UserMenu />
      </div>
    </header>
  );
}
