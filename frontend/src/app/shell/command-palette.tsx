import { useNavigate } from '@tanstack/react-router';
import { Keyboard, LogOut, Monitor, Moon, Sun } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { signOut, useAuthStore } from '@/features/auth';
import type { Theme } from '@/theme/theme-context';
import { useTheme } from '@/theme/use-theme';
import { navigationFor } from './navigation';
import { displayKeys, useShortcuts } from './shortcuts';
import { useShellUi } from './ui-store';

const THEME_ACTIONS: readonly { value: Theme; icon: typeof Sun }[] = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

/**
 * Emplacement de la palette ⌘K : pour l'instant la navigation ouverte au rôle et quelques actions.
 * La recherche dans les données (clients, factures, articles…) s'y ajoutera à l'étape F18.
 */
export function CommandPalette() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const open = useShellUi((s) => s.paletteOpen);
  const setOpen = useShellUi((s) => s.setPaletteOpen);
  const openShortcutsHelp = useShellUi((s) => s.setShortcutsHelpOpen);
  const role = useAuthStore((s) => s.profile?.role);
  const { setTheme } = useTheme();
  const { data: shortcuts } = useShortcuts();

  const keysFor = (action: string | undefined) => shortcuts?.find((s) => s.action === action)?.keys;
  const run = (task: () => void) => {
    setOpen(false);
    task();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t('palette.title')}
      description={t('palette.description')}
    >
      <CommandInput placeholder={t('palette.placeholder')} />
      <CommandList>
        <CommandEmpty>{t('palette.empty')}</CommandEmpty>
        {navigationFor(role).map((section) => (
          <CommandGroup
            key={section.id}
            heading={
              section.label ? t(`nav.sections.${section.label}` as const) : t('palette.navigation')
            }
          >
            {section.items.map((item) => {
              const keys = keysFor(item.shortcut);
              const Icon = item.icon;
              return (
                <CommandItem
                  key={item.id}
                  onSelect={() => run(() => void navigate({ to: item.to }))}
                >
                  <Icon />
                  {t(`nav.items.${item.label}` as const)}
                  {keys ? (
                    <CommandShortcut>
                      {displayKeys(keys)
                        .map((p) => p.join(''))
                        .join(' ')}
                    </CommandShortcut>
                  ) : null}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}
        <CommandSeparator />
        <CommandGroup heading={t('palette.actions')}>
          {THEME_ACTIONS.map(({ value, icon: Icon }) => (
            <CommandItem key={value} onSelect={() => run(() => setTheme(value))}>
              <Icon />
              {t('palette.theme', { theme: t(`theme.${value}` as const) })}
            </CommandItem>
          ))}
          <CommandItem onSelect={() => run(() => openShortcutsHelp(true))}>
            <Keyboard />
            {t('shell.shortcuts')}
          </CommandItem>
          <CommandItem onSelect={() => run(() => void signOut())}>
            <LogOut />
            {t('shell.logout')}
          </CommandItem>
        </CommandGroup>
      </CommandList>
    </CommandDialog>
  );
}
