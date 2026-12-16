import { Star } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { useIsFavorite, useToggleFavorite, type FavoriteType } from './shortcuts-api';

/** Étoile d'une fiche : épingle l'objet dans les favoris de la barre latérale. */
export function FavoriteButton({
  type,
  id,
  className,
}: {
  type: FavoriteType;
  id: string;
  className?: string;
}) {
  const { t } = useTranslation();
  const pinned = useIsFavorite(type, id);
  const toggle = useToggleFavorite();
  const label = pinned ? t('shortcuts.favorites.unpin') : t('shortcuts.favorites.pin');

  return (
    <Button
      type="button"
      variant="ghost"
      size="icon"
      aria-label={label}
      aria-pressed={pinned}
      title={label}
      disabled={toggle.isPending}
      className={cn('shrink-0', className)}
      onClick={() =>
        toggle.mutate(
          { type, id, pinned },
          {
            onSuccess: () =>
              toast.success(
                pinned ? t('shortcuts.favorites.unpinned') : t('shortcuts.favorites.pinned'),
              ),
            onError: () => toast.error(t('shortcuts.favorites.error')),
          },
        )
      }
    >
      <Star
        className={cn(
          'size-4',
          pinned && 'fill-[var(--status-warning)] text-[var(--status-warning)]',
        )}
        aria-hidden
      />
    </Button>
  );
}
