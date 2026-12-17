import { useNavigate } from '@tanstack/react-router';
import {
  Activity,
  Keyboard,
  LogOut,
  Monitor,
  Moon,
  Shield,
  Sun,
  UserRound,
  Settings2,
} from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { isRole } from '@/api/permissions';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { signOut, useAuthStore } from '@/features/auth';
import { env } from '@/config/env';
import { initials } from '@/lib/initials';
import type { Theme } from '@/theme/theme-context';
import { useTheme } from '@/theme/use-theme';
import { useShellUi } from './ui-store';

const THEMES: readonly { value: Theme; icon: typeof Sun }[] = [
  { value: 'system', icon: Monitor },
  { value: 'light', icon: Sun },
  { value: 'dark', icon: Moon },
];

function isTheme(value: string): value is Theme {
  return THEMES.some((option) => option.value === value);
}

export function UserMenu() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const profile = useAuthStore((s) => s.profile);
  const { theme, setTheme } = useTheme();
  const openShortcutsHelp = useShellUi((s) => s.setShortcutsHelpOpen);
  const role = profile?.role;

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button
          variant="ghost"
          size="icon"
          className="rounded-full"
          aria-label={t('shell.userMenu')}
        >
          {/* L'avatar est une image publique : URL stable, sans en-tête d'authentification. */}
          <Avatar className="size-7">
            {profile?.avatar_url ? <AvatarImage src={mediaUrl(profile.avatar_url)} alt="" /> : null}
            <AvatarFallback className="text-xs">{initials(profile?.name)}</AvatarFallback>
          </Avatar>
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <DropdownMenuLabel className="space-y-0.5 font-normal">
          <p className="truncate text-sm font-medium text-foreground">{profile?.name}</p>
          {profile?.email ? (
            <p className="truncate text-xs text-muted-foreground">{profile.email}</p>
          ) : null}
          {isRole(role) ? (
            <p className="text-xs text-muted-foreground">{t(`roles.${role}` as const)}</p>
          ) : null}
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuGroup>
          <DropdownMenuItem onSelect={() => void navigate({ to: '/account/profile' })}>
            <UserRound />
            {t('shell.profile')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void navigate({ to: '/account/security' })}>
            <Shield />
            {t('shell.security')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => openShortcutsHelp(true)}>
            <Keyboard />
            {t('shell.shortcuts')}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => void navigate({ to: '/account/shortcuts' })}>
            <Settings2 />
            {t('shell.shortcutSettings')}
          </DropdownMenuItem>
          {env.statusPageUrl ? (
            <DropdownMenuItem asChild>
              <a href={env.statusPageUrl} target="_blank" rel="noopener noreferrer">
                <Activity />
                {t('status.link')}
              </a>
            </DropdownMenuItem>
          ) : null}
          <DropdownMenuSub>
            <DropdownMenuSubTrigger>
              <Monitor />
              {t('theme.label')}
            </DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuRadioGroup
                value={theme}
                onValueChange={(value) => isTheme(value) && setTheme(value)}
              >
                {THEMES.map(({ value, icon: Icon }) => (
                  <DropdownMenuRadioItem key={value} value={value}>
                    <Icon />
                    {t(`theme.${value}` as const)}
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        </DropdownMenuGroup>
        <DropdownMenuSeparator />
        <DropdownMenuItem variant="destructive" onSelect={() => void signOut()}>
          <LogOut />
          {t('shell.logout')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
