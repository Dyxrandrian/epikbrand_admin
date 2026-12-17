import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/utils';

export function ThreeDots({ className, label }: { className?: string; label?: string }) {
  const { t } = useTranslation();
  return (
    <output
      aria-label={label ?? t('states.loading')}
      className={cn('inline-flex items-center gap-1', className)}
    >
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className="size-2 animate-pulse rounded-full bg-brand-gold motion-reduce:animate-none"
          style={{ animationDelay: `${index * 150}ms` }}
        />
      ))}
    </output>
  );
}
