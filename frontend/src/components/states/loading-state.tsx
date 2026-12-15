import { useTranslation } from 'react-i18next';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';

interface LoadingStateProps {
  /** Nombre de lignes du squelette. */
  rows?: number;
  className?: string;
}

/** Squelette de liste (R29) : annoncé aux lecteurs d'écran, sans texte qui clignote. */
export function LoadingState({ rows = 5, className }: LoadingStateProps) {
  const { t } = useTranslation();
  return (
    <div aria-busy="true" aria-label={t('states.loading')} className={cn('space-y-3', className)}>
      {Array.from({ length: rows }, (_, index) => (
        <Skeleton key={index} className="h-9 w-full" />
      ))}
    </div>
  );
}
