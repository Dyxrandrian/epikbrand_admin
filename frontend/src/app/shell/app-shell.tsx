import { useMemo } from 'react';
import { Outlet, useNavigate } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useAuthStore } from '@/features/auth';
import { useCompanyLocaleSync } from '@/features/company';
import { useNotificationStream } from '@/features/notifications';
import { CommandPalette } from './command-palette';
import {
  QuickActionsDialog,
  QuickCreateHost,
  useQuickActionContext,
  useRunQuickAction,
} from './quick-actions';
import { useQuickActions } from '@/features/shortcuts';
import { navigationFor } from './navigation';
import { useKeyboardShortcuts, useShortcuts } from './shortcuts';
import { ShortcutsHelp } from './shortcuts-help';
import { MobileSidebar, Sidebar } from './sidebar';
import { Topbar } from './topbar';
import { useShellUi } from './ui-store';

const NO_SHORTCUTS: never[] = [];

/** Gestes de l'interface pour chaque action du catalogue de raccourcis, selon le rôle. */
function useShortcutHandlers(): Record<string, () => void> {
  const navigate = useNavigate();
  const role = useAuthStore((s) => s.profile?.role);
  const platformAdmin = useAuthStore((s) => s.profile?.is_platform_admin === true);
  // Créations ouvertes au rôle, préremplies d'après la page (c t, c i…).
  const context = useQuickActionContext();
  const { data: quickActions } = useQuickActions(context, true);
  const runQuickAction = useRunQuickAction();

  return useMemo(() => {
    const handlers: Record<string, () => void> = {
      open_search: () => useShellUi.getState().setPaletteOpen(true),
      open_quick_actions: () => useShellUi.getState().setQuickActionsOpen(true),
      toggle_help: () => {
        const { shortcutsHelpOpen, setShortcutsHelpOpen } = useShellUi.getState();
        setShortcutsHelpOpen(!shortcutsHelpOpen);
      },
    };
    // Les « aller à » ne visent que les pages ouvertes à ce rôle.
    for (const section of navigationFor(role, platformAdmin)) {
      for (const item of section.items) {
        if (item.shortcut) handlers[item.shortcut] = () => void navigate({ to: item.to });
      }
    }
    for (const action of quickActions ?? []) handlers[action.key] = () => runQuickAction(action);
    return handlers;
  }, [navigate, role, platformAdmin, quickActions, runQuickAction]);
}

export function AppShell() {
  const { t } = useTranslation();
  useCompanyLocaleSync();
  useNotificationStream();
  const { data: shortcuts = NO_SHORTCUTS } = useShortcuts();
  const handlers = useShortcutHandlers();
  const activeActions = useMemo(() => new Set(Object.keys(handlers)), [handlers]);
  useKeyboardShortcuts(shortcuts, handlers);

  return (
    <TooltipProvider delayDuration={300}>
      <a
        href="#main"
        className="sr-only z-50 rounded-md bg-background px-3 py-2 text-sm focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:ring-2 focus:ring-ring"
      >
        {t('shell.skipToContent')}
      </a>
      <div className="flex min-h-dvh bg-background text-foreground">
        <Sidebar />
        <MobileSidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Topbar />
          <main id="main" tabIndex={-1} className="flex-1 outline-none">
            <Outlet />
          </main>
        </div>
      </div>
      <CommandPalette />
      <QuickActionsDialog />
      <QuickCreateHost />
      <ShortcutsHelp activeActions={activeActions} />
    </TooltipProvider>
  );
}
