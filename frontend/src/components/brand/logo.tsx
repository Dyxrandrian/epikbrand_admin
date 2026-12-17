import { useTranslation } from 'react-i18next';
import { useTheme } from '@/theme/use-theme';

const SRC = {
  light: '/brand/tupleo_logo_transparent.svg',
  dark: '/brand/tupleo_logo_sidebar.svg',
  icon: '/brand/tupleo_icone.svg',
} as const;

interface LogoProps {
  variant?: 'full' | 'icon' | 'sidebar';
  className?: string;
}

export function Logo({ variant = 'full', className }: LogoProps) {
  const { t } = useTranslation();
  const { resolvedTheme } = useTheme();
  // La barre latérale suit le thème (claire en mode clair) : la variante « sidebar » aussi.
  const src = variant === 'icon' ? SRC.icon : resolvedTheme === 'dark' ? SRC.dark : SRC.light;
  return <img src={src} alt={t('appName')} className={className} draggable={false} />;
}
