import { useTranslation } from 'react-i18next';
import { mediaUrl } from '@/api/media-url';
import { Logo } from '@/components/brand/logo';
import { cn } from '@/lib/utils';
import { brandTitle } from './apply-branding';
import { useBranding } from './workspace-store';

/**
 * Marque affichée en tête (connexion, menu) : logo et « <Nom> Admin » sur le sous-domaine d'une
 * entreprise, logo Tupleo sur le domaine principal.
 */
export function BrandMark({
  variant = 'full',
  tone = 'default',
  className,
}: {
  variant?: 'full' | 'icon';
  /** « sidebar » : sur fond sombre. */
  tone?: 'default' | 'sidebar';
  className?: string;
}) {
  const branding = useBranding();
  if (!branding) {
    return (
      <Logo
        variant={variant === 'icon' ? 'icon' : tone === 'sidebar' ? 'sidebar' : 'full'}
        className={className ?? (variant === 'icon' ? 'size-6' : 'h-6 w-auto')}
      />
    );
  }
  const logo = mediaUrl(branding.logo_url);
  const mark = logo ? (
    <img
      src={logo}
      alt=""
      draggable={false}
      className="size-7 shrink-0 rounded-md bg-white object-contain"
    />
  ) : (
    <span
      aria-hidden
      className="grid size-7 shrink-0 place-items-center rounded-md bg-primary text-sm font-semibold text-primary-foreground"
    >
      {branding.name.slice(0, 1).toUpperCase()}
    </span>
  );
  if (variant === 'icon') return <span title={brandTitle(branding)}>{mark}</span>;
  return (
    <span className={cn('flex min-w-0 items-center gap-2', className)}>
      {mark}
      <span
        className={cn(
          'truncate text-[15px] font-semibold',
          tone === 'sidebar' ? 'text-sidebar-foreground' : 'text-foreground',
        )}
      >
        {brandTitle(branding)}
      </span>
    </span>
  );
}

/** « Propulsé par Tupleo » : la super-marque reste visible sous chaque espace. */
export function PoweredBy({ className }: { className?: string }) {
  const { t } = useTranslation();
  const branding = useBranding();
  if (!branding) return null;
  return (
    <p className={cn('flex items-center gap-1.5 text-xs text-muted-foreground', className)}>
      {t('workspace.poweredBy')}
      <img src="/brand/tupleo_icone.svg" alt="" className="size-3.5" draggable={false} />
      <span className="font-medium">Tupleo</span>
    </p>
  );
}
