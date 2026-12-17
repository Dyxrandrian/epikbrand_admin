import { Activity } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { env } from '@/config/env';
import { cn } from '@/lib/utils';

/**
 * Lien vers la page de statut publique (Instatus), hébergée hors de l'application : elle reste
 * consultable quand l'application ou la connexion sont en panne. Rien n'est affiché tant que
 * VITE_STATUS_PAGE_URL n'est pas configurée.
 */
export function StatusPageLink({ className, label }: { className?: string; label?: string }) {
  const { t } = useTranslation();
  if (!env.statusPageUrl) return null;
  return (
    <a
      href={env.statusPageUrl}
      target="_blank"
      rel="noopener noreferrer"
      className={cn(
        'inline-flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground hover:underline',
        className,
      )}
    >
      <Activity className="size-3.5" aria-hidden />
      {label ?? t('status.link')}
    </a>
  );
}
