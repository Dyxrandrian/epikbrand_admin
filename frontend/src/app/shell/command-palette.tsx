import { useState } from 'react';
import { useRouter } from '@tanstack/react-router';
import {
  History,
  Keyboard,
  Loader2,
  LogOut,
  Monitor,
  Moon,
  Settings2,
  Star,
  Sun,
  Zap,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import {
  Command,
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
import {
  appPath,
  displayKeys,
  EntityIcon,
  SEARCH_MIN_LENGTH,
  useClearRecent,
  useFavorites,
  useGlobalSearch,
  useResume,
  useShortcuts,
} from '@/features/shortcuts';
import { useDebouncedValue } from '@/lib/use-debounced-value';
import type { Theme } from '@/theme/theme-context';
import { useTheme } from '@/theme/use-theme';
import { navigationFor } from './navigation';
import { useShellUi } from './ui-store';

const THEME_ACTIONS: readonly { value: Theme; icon: typeof Sun }[] = [
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
  { value: 'system', icon: Monitor },
];

/** Comparaison sans accents ni casse, pour filtrer les entrées locales pendant une recherche. */
const fold = (value: string) => value.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

/**
 * Palette ⌘K. Sans saisie : reprendre, favoris, navigation et actions. Dès deux caractères :
 * la recherche du serveur (clients, projets, tâches, factures, articles… selon le rôle, R17),
 * puis les pages et actions dont le nom correspond.
 */
export function CommandPalette() {
  const open = useShellUi((s) => s.paletteOpen);
  const setOpen = useShellUi((s) => s.setPaletteOpen);
  const { t } = useTranslation();
  return (
    <CommandDialog
      open={open}
      onOpenChange={setOpen}
      title={t('palette.title')}
      description={t('palette.description')}
      className="sm:max-w-xl"
    >
      {/* Remis à zéro à chaque ouverture : saisie vide, sélection en tête. */}
      {open ? <PaletteBody /> : null}
    </CommandDialog>
  );
}

function PaletteBody() {
  const { t } = useTranslation();
  const router = useRouter();
  const setOpen = useShellUi((s) => s.setPaletteOpen);
  const openShortcutsHelp = useShellUi((s) => s.setShortcutsHelpOpen);
  const openQuickActions = useShellUi((s) => s.setQuickActionsOpen);
  const role = useAuthStore((s) => s.profile?.role);
  const platformAdmin = useAuthStore((s) => s.profile?.is_platform_admin === true);
  const { setTheme } = useTheme();
  const { data: shortcuts } = useShortcuts();
  const [query, setQuery] = useState('');
  const debounced = useDebouncedValue(query.trim(), 200);
  const searching = query.trim().length >= SEARCH_MIN_LENGTH;
  const search = useGlobalSearch(searching ? debounced : '');
  const resume = useResume(!searching);
  const favorites = useFavorites();
  const clearRecent = useClearRecent();

  const keysFor = (action: string | undefined) => shortcuts?.find((s) => s.action === action)?.keys;
  const keyHint = (action: string | undefined) => {
    const keys = keysFor(action);
    return keys ? (
      <CommandShortcut>
        {displayKeys(keys)
          .map((press) => press.join(''))
          .join(' ')}
      </CommandShortcut>
    ) : null;
  };
  const run = (task: () => void) => {
    setOpen(false);
    task();
  };
  const go = (link: string) => run(() => void router.navigate({ href: appPath(link) }));

  // Pendant une recherche, le filtre local de cmdk est coupé : on filtre nous-mêmes les pages.
  const needle = fold(query.trim());
  const matches = (label: string) => !searching || fold(label).includes(needle);
  const sections = navigationFor(role, platformAdmin)
    .map((section) => ({
      ...section,
      items: section.items.filter((item) => matches(t(`nav.items.${item.label}` as const))),
    }))
    .filter((section) => section.items.length > 0);

  const actions = [
    {
      id: 'quick',
      label: t('palette.quickActions'),
      icon: Zap,
      shortcut: 'open_quick_actions',
      onSelect: () => openQuickActions(true),
    },
    ...THEME_ACTIONS.map(({ value, icon }) => ({
      id: `theme-${value}`,
      label: t('palette.theme', { theme: t(`theme.${value}` as const) }),
      icon,
      shortcut: undefined,
      onSelect: () => run(() => setTheme(value)),
    })),
    {
      id: 'help',
      label: t('shell.shortcuts'),
      icon: Keyboard,
      shortcut: 'toggle_help',
      onSelect: () => openShortcutsHelp(true),
    },
    {
      id: 'shortcut-settings',
      label: t('palette.shortcutSettings'),
      icon: Settings2,
      shortcut: undefined,
      onSelect: () => go('/account/shortcuts'),
    },
    {
      id: 'clear-recent',
      label: t('palette.clearRecent'),
      icon: History,
      shortcut: undefined,
      onSelect: () =>
        run(() =>
          clearRecent.mutate(undefined, {
            onSuccess: () => toast.success(t('palette.recentCleared')),
          }),
        ),
    },
    {
      id: 'logout',
      label: t('shell.logout'),
      icon: LogOut,
      shortcut: undefined,
      onSelect: () => run(() => void signOut()),
    },
  ].filter((action) => matches(action.label));

  const groups = searching ? (search.data?.groups ?? []) : [];
  const waiting = searching && (search.isFetching || debounced !== query.trim());

  return (
    <Command shouldFilter={!searching} loop>
      <CommandInput
        value={query}
        onValueChange={setQuery}
        placeholder={t('palette.placeholder')}
        aria-busy={waiting || undefined}
      />
      <CommandList className="max-h-[min(28rem,60vh)]">
        {waiting && groups.length === 0 ? (
          <div className="flex items-center gap-2 px-3 py-6 text-sm text-muted-foreground">
            <Loader2 className="size-4 animate-spin" aria-hidden />
            {t('palette.searching')}
          </div>
        ) : (
          <CommandEmpty>{t('palette.empty')}</CommandEmpty>
        )}

        {/* Résultats du serveur, déjà filtrés selon le rôle. */}
        {groups.map((group) => (
          <CommandGroup key={group.type} heading={group.label}>
            {group.items.map((item) => (
              <CommandItem
                key={`${item.type}:${item.id}`}
                value={`${item.type}:${item.id}`}
                onSelect={() => go(item.link)}
              >
                <EntityIcon type={item.type} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{item.title}</span>
                  {item.subtitle ? (
                    <span className="truncate text-xs text-muted-foreground">{item.subtitle}</span>
                  ) : null}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ))}
        {searching && search.data?.partial ? (
          <p className="px-3 py-2 text-xs text-muted-foreground">{t('palette.partial')}</p>
        ) : null}

        {!searching && resume.data?.length ? (
          <CommandGroup heading={t('palette.resume')}>
            {resume.data.map((item) => (
              <CommandItem
                key={`resume:${item.entity_type}:${item.entity_id}`}
                value={`resume ${item.title} ${item.subtitle ?? ''}`}
                onSelect={() => go(item.link)}
              >
                <EntityIcon type={item.entity_type} />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate">{item.title}</span>
                  {item.subtitle ? (
                    <span className="truncate text-xs text-muted-foreground">{item.subtitle}</span>
                  ) : null}
                </span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {!searching && favorites.data?.length ? (
          <CommandGroup heading={t('palette.favorites')}>
            {favorites.data.slice(0, 8).map((item) => (
              <CommandItem
                key={`fav:${item.entity_type}:${item.entity_id}`}
                value={`favori ${item.title}`}
                onSelect={() => go(item.link)}
              >
                <Star />
                <span className="truncate">{item.title}</span>
              </CommandItem>
            ))}
          </CommandGroup>
        ) : null}

        {sections.map((section) => (
          <CommandGroup
            key={section.id}
            heading={
              section.label ? t(`nav.sections.${section.label}` as const) : t('palette.navigation')
            }
          >
            {section.items.map((item) => {
              const Icon = item.icon;
              const label = t(`nav.items.${item.label}` as const);
              return (
                <CommandItem
                  key={item.id}
                  value={`nav ${section.id} ${label}`}
                  onSelect={() => run(() => void router.navigate({ to: item.to }))}
                >
                  <Icon />
                  {label}
                  {keyHint(item.shortcut)}
                </CommandItem>
              );
            })}
          </CommandGroup>
        ))}

        {actions.length ? (
          <>
            <CommandSeparator />
            <CommandGroup heading={t('palette.actions')}>
              {actions.map((action) => {
                const Icon = action.icon;
                return (
                  <CommandItem
                    key={action.id}
                    value={`action ${action.label}`}
                    onSelect={action.onSelect}
                  >
                    <Icon />
                    {action.label}
                    {keyHint(action.shortcut)}
                  </CommandItem>
                );
              })}
            </CommandGroup>
          </>
        ) : null}
      </CommandList>
    </Command>
  );
}
