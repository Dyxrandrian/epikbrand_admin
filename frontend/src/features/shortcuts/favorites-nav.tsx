import { useState } from 'react';
import { Link } from '@tanstack/react-router';
import { ArrowDown, ArrowUp, Settings2, Star, X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';
import { EntityIcon } from './entity-icon';
import {
  appPath,
  useFavorites,
  useReorderFavorites,
  useToggleFavorite,
  type Favorite,
} from './shortcuts-api';

const LINK_CLASS =
  'flex h-8 items-center gap-2.5 rounded-md px-2 text-sm text-sidebar-foreground/80 outline-none transition-colors hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring data-[status=active]:bg-sidebar-accent data-[status=active]:font-medium data-[status=active]:text-sidebar-accent-foreground';

/** Section « Favoris » de la barre latérale, dans l'ordre choisi par la personne. */
export function FavoritesNav({
  collapsed,
  onNavigate,
}: {
  collapsed: boolean;
  onNavigate?: () => void;
}) {
  const { t } = useTranslation();
  const { data: favorites = [] } = useFavorites();
  const [managing, setManaging] = useState(false);
  if (favorites.length === 0) return null;

  return (
    <div className="space-y-0.5">
      {collapsed ? (
        <div className="mx-2 mb-1 border-t border-sidebar-border" />
      ) : (
        <div className="flex items-center justify-between px-2 pb-1">
          <p className="text-xs font-medium text-sidebar-foreground/75">
            {t('shortcuts.favorites.title')}
          </p>
          <button
            type="button"
            onClick={() => setManaging(true)}
            aria-label={t('shortcuts.favorites.manage')}
            title={t('shortcuts.favorites.manage')}
            className="rounded p-0.5 text-sidebar-foreground/75 outline-none hover:text-sidebar-foreground focus-visible:ring-2 focus-visible:ring-sidebar-ring"
          >
            <Settings2 className="size-3.5" aria-hidden />
          </button>
        </div>
      )}
      <ul className="space-y-0.5">
        {favorites.map((favorite) => {
          const link = (
            <Link
              to={appPath(favorite.link)}
              onClick={onNavigate}
              className={cn(LINK_CLASS, collapsed && 'justify-center px-0')}
            >
              <EntityIcon type={favorite.entity_type} className="size-4 shrink-0" />
              {collapsed ? (
                <span className="sr-only">{favorite.title}</span>
              ) : (
                <span className="truncate">{favorite.title}</span>
              )}
            </Link>
          );
          return (
            <li key={`${favorite.entity_type}:${favorite.entity_id}`}>
              {collapsed ? (
                <Tooltip>
                  <TooltipTrigger asChild>{link}</TooltipTrigger>
                  <TooltipContent side="right">{favorite.title}</TooltipContent>
                </Tooltip>
              ) : (
                link
              )}
            </li>
          );
        })}
      </ul>
      <ManageFavoritesDialog open={managing} onOpenChange={setManaging} favorites={favorites} />
    </div>
  );
}

/** Réordonner (flèches, au clavier comme à la souris) ou retirer des favoris. */
function ManageFavoritesDialog({
  open,
  onOpenChange,
  favorites,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  favorites: Favorite[];
}) {
  const { t } = useTranslation();
  const reorder = useReorderFavorites();
  const toggle = useToggleFavorite();

  const move = (index: number, delta: number) => {
    const next = [...favorites];
    const [item] = next.splice(index, 1);
    if (!item) return;
    next.splice(index + delta, 0, item);
    reorder.mutate(next, { onError: () => toast.error(t('shortcuts.favorites.error')) });
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('shortcuts.favorites.manageTitle')}</DialogTitle>
          <DialogDescription>{t('shortcuts.favorites.manageDescription')}</DialogDescription>
        </DialogHeader>
        {favorites.length === 0 ? (
          <p className="flex items-center gap-2 text-sm text-muted-foreground">
            <Star className="size-4" aria-hidden />
            {t('shortcuts.favorites.empty')}
          </p>
        ) : (
          <ol className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {favorites.map((favorite, index) => (
              <li
                key={`${favorite.entity_type}:${favorite.entity_id}`}
                className="flex items-center gap-2 py-2"
              >
                <EntityIcon
                  type={favorite.entity_type}
                  className="size-4 shrink-0 text-muted-foreground"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm">{favorite.title}</span>
                  {favorite.subtitle ? (
                    <span className="block truncate text-xs text-muted-foreground">
                      {favorite.subtitle}
                    </span>
                  ) : null}
                </span>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={index === 0 || reorder.isPending}
                  onClick={() => move(index, -1)}
                  aria-label={t('shortcuts.favorites.moveUp', { title: favorite.title })}
                >
                  <ArrowUp className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={index === favorites.length - 1 || reorder.isPending}
                  onClick={() => move(index, 1)}
                  aria-label={t('shortcuts.favorites.moveDown', { title: favorite.title })}
                >
                  <ArrowDown className="size-4" aria-hidden />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={toggle.isPending}
                  onClick={() =>
                    toggle.mutate(
                      { type: favorite.entity_type, id: favorite.entity_id, pinned: true },
                      { onError: () => toast.error(t('shortcuts.favorites.error')) },
                    )
                  }
                  aria-label={t('shortcuts.favorites.remove', { title: favorite.title })}
                >
                  <X className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ol>
        )}
      </DialogContent>
    </Dialog>
  );
}
