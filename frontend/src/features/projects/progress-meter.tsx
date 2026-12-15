import { useTranslation } from 'react-i18next';
import { formatPercent } from '@/lib/format';

/** Avancement d'un projet (tâches terminées sur le total), de 0 à 100. */
export function ProgressMeter({
  value,
  label,
}: {
  value: number | null | undefined;
  /** Nom de l'élément mesuré, pour les lecteurs d'écran. */
  label: string;
}) {
  const { t } = useTranslation();
  if (value === null || value === undefined) return null;
  const percent = Math.min(100, Math.max(0, value));
  return (
    <div className="flex items-center gap-2">
      <progress
        value={percent}
        max={100}
        aria-label={t('projects.progressOf', { title: label })}
        className="h-1.5 w-full min-w-16 overflow-hidden rounded-full [&::-moz-progress-bar]:bg-primary [&::-webkit-progress-bar]:bg-muted [&::-webkit-progress-value]:bg-primary"
      />
      <span className="w-10 shrink-0 text-right text-xs text-muted-foreground tabular-nums">
        {formatPercent(percent / 100, 0)}
      </span>
    </div>
  );
}
