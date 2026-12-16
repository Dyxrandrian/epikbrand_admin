import { useEffect, useRef, useState } from 'react';
import { Bookmark, Check, Share2, Star, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isApiError } from '@/api/api-error';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  useCreateView,
  useDeleteView,
  useSavedViews,
  useUpdateView,
  useViewResources,
  type SavedView,
  type ViewResource,
} from './shortcuts-api';
import { configToSearch, isPristine, sameConfig, searchToConfig } from './view-config';

type Search = Record<string, unknown>;

/**
 * Vues enregistrées d'une liste : appliquer, enregistrer l'état actuel (filtres, tri, taille de page),
 * partager avec l'équipe, choisir la vue par défaut (appliquée quand la liste s'ouvre sans filtre).
 */
export function SavedViewsMenu({
  resource,
  search,
  onApply,
}: {
  resource: ViewResource;
  search: Search;
  onApply: (next: Search, options: { replace: boolean }) => void;
}) {
  const { t } = useTranslation();
  const views = useSavedViews(resource);
  const resources = useViewResources();
  const [saving, setSaving] = useState(false);
  const [managing, setManaging] = useState(false);

  const allowed =
    resources.data?.find((r) => r.resource === resource)?.filters.map((f) => f.name) ?? [];
  const ready = resources.isSuccess && views.isSuccess;
  const current = searchToConfig(resource, search, allowed);
  const active = views.data?.find((view) => sameConfig(view.config, current));
  const mine = views.data?.filter((view) => view.is_owner) ?? [];
  const shared = views.data?.filter((view) => !view.is_owner) ?? [];

  const apply = (view: SavedView, replace = false) =>
    onApply(configToSearch(resource, view.config, search, allowed), { replace });

  // Vue par défaut : une seule fois à l'ouverture de la liste, si l'URL ne porte aucun filtre.
  const defaultApplied = useRef(false);
  const fallback = views.data?.find((view) => view.is_default && view.is_owner);
  const defaultSearch =
    ready && fallback && isPristine(search, allowed)
      ? configToSearch(resource, fallback.config, search, allowed)
      : null;
  useEffect(() => {
    // Décision prise une fois les données arrivées ; la suite ne la rejoue pas.
    if (defaultApplied.current || !ready) return;
    defaultApplied.current = true;
    if (defaultSearch) onApply(defaultSearch, { replace: true });
  }, [ready, defaultSearch, onApply]);

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="outline" disabled={!ready}>
            <Bookmark aria-hidden />
            <span className="max-w-40 truncate">
              {active ? active.name : t('shortcuts.views.button')}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-72">
          {mine.length > 0 ? (
            <>
              <DropdownMenuLabel>{t('shortcuts.views.mine')}</DropdownMenuLabel>
              {mine.map((view) => (
                <ViewItem
                  key={view.id}
                  view={view}
                  active={view === active}
                  onSelect={() => apply(view)}
                />
              ))}
            </>
          ) : null}
          {shared.length > 0 ? (
            <>
              {mine.length > 0 ? <DropdownMenuSeparator /> : null}
              <DropdownMenuLabel>{t('shortcuts.views.shared')}</DropdownMenuLabel>
              {shared.map((view) => (
                <ViewItem
                  key={view.id}
                  view={view}
                  active={view === active}
                  onSelect={() => apply(view)}
                />
              ))}
            </>
          ) : null}
          {mine.length + shared.length === 0 ? (
            <p className="px-2 py-1.5 text-sm text-muted-foreground">
              {t('shortcuts.views.empty')}
            </p>
          ) : null}
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={() => setSaving(true)}>
            <Bookmark aria-hidden />
            {t('shortcuts.views.saveCurrent')}
          </DropdownMenuItem>
          {mine.length > 0 ? (
            <DropdownMenuItem onSelect={() => setManaging(true)}>
              <Star aria-hidden />
              {t('shortcuts.views.manage')}
            </DropdownMenuItem>
          ) : null}
        </DropdownMenuContent>
      </DropdownMenu>
      <SaveViewDialog open={saving} onOpenChange={setSaving} resource={resource} config={current} />
      <ManageViewsDialog
        open={managing}
        onOpenChange={setManaging}
        resource={resource}
        views={mine}
      />
    </>
  );
}

function ViewItem({
  view,
  active,
  onSelect,
}: {
  view: SavedView;
  active: boolean;
  onSelect: () => void;
}) {
  const { t } = useTranslation();
  return (
    <DropdownMenuItem onSelect={onSelect}>
      {active ? <Check aria-hidden /> : <span aria-hidden className="size-4" />}
      <span className="min-w-0 flex-1">
        <span className="block truncate">{view.name}</span>
        {!view.is_owner && view.owner ? (
          <span className="block truncate text-xs text-muted-foreground">
            {t('shortcuts.views.by', { name: view.owner.name })}
          </span>
        ) : null}
      </span>
      {view.is_default && view.is_owner ? (
        <Star aria-label={t('shortcuts.views.default')} className="text-muted-foreground" />
      ) : null}
      {view.is_shared && view.is_owner ? (
        <Share2 aria-label={t('shortcuts.views.isShared')} className="text-muted-foreground" />
      ) : null}
    </DropdownMenuItem>
  );
}

function SaveViewDialog({
  open,
  onOpenChange,
  resource,
  config,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: ViewResource;
  config: SavedView['config'];
}) {
  const { t } = useTranslation();
  const create = useCreateView(resource);
  const [name, setName] = useState('');
  const [shared, setShared] = useState(false);
  const [isDefault, setIsDefault] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const close = (next: boolean) => {
    onOpenChange(next);
    if (!next) {
      setName('');
      setShared(false);
      setIsDefault(false);
      setError(null);
    }
  };

  const submit = () => {
    const trimmed = name.trim();
    if (!trimmed) {
      setError(t('forms.required'));
      return;
    }
    create.mutate(
      { name: trimmed.slice(0, 100), config, is_shared: shared, is_default: isDefault },
      {
        onSuccess: (view) => {
          toast.success(t('shortcuts.views.saved', { name: view.name }));
          close(false);
        },
        onError: (err) => setError(isApiError(err) ? err.message : t('shortcuts.views.error')),
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={close}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('shortcuts.views.saveTitle')}</DialogTitle>
          <DialogDescription>{t('shortcuts.views.saveDescription')}</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(event) => {
            event.preventDefault();
            submit();
          }}
        >
          <div className="space-y-1.5">
            <Label htmlFor="view-name">{t('shortcuts.views.name')}</Label>
            <Input
              id="view-name"
              value={name}
              maxLength={100}
              onChange={(event) => setName(event.target.value)}
              aria-invalid={error ? true : undefined}
              aria-describedby={error ? 'view-name-error' : undefined}
            />
            {error ? (
              <p id="view-name-error" className="text-sm text-destructive">
                {error}
              </p>
            ) : null}
          </div>
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox checked={shared} onCheckedChange={(value) => setShared(value === true)} />
            {t('shortcuts.views.shareLabel')}
          </Label>
          <Label className="flex items-center gap-2 font-normal">
            <Checkbox
              checked={isDefault}
              onCheckedChange={(value) => setIsDefault(value === true)}
            />
            {t('shortcuts.views.defaultLabel')}
          </Label>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => close(false)}>
              {t('actions.cancel')}
            </Button>
            <Button type="submit" disabled={create.isPending}>
              {create.isPending ? t('actions.working') : t('actions.save')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ManageViewsDialog({
  open,
  onOpenChange,
  resource,
  views,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  resource: ViewResource;
  views: SavedView[];
}) {
  const { t } = useTranslation();
  const update = useUpdateView(resource);
  const remove = useDeleteView(resource);
  const failed = () => toast.error(t('shortcuts.views.error'));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t('shortcuts.views.manageTitle')}</DialogTitle>
          <DialogDescription>{t('shortcuts.views.manageDescription')}</DialogDescription>
        </DialogHeader>
        {views.length === 0 ? (
          <p className="text-sm text-muted-foreground">{t('shortcuts.views.empty')}</p>
        ) : (
          <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
            {views.map((view) => (
              <li key={view.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 py-2.5">
                <span className="min-w-0 flex-1 truncate text-sm font-medium">{view.name}</span>
                <Label className="flex items-center gap-1.5 text-xs font-normal">
                  <Checkbox
                    checked={view.is_shared}
                    disabled={update.isPending}
                    onCheckedChange={(value) =>
                      update.mutate({ id: view.id, is_shared: value === true }, { onError: failed })
                    }
                  />
                  {t('shortcuts.views.isShared')}
                </Label>
                <Label className="flex items-center gap-1.5 text-xs font-normal">
                  <Checkbox
                    checked={view.is_default}
                    disabled={update.isPending}
                    onCheckedChange={(value) =>
                      update.mutate(
                        { id: view.id, is_default: value === true },
                        { onError: failed },
                      )
                    }
                  />
                  {t('shortcuts.views.default')}
                </Label>
                <Button
                  variant="ghost"
                  size="icon"
                  disabled={remove.isPending}
                  aria-label={t('shortcuts.views.delete', { name: view.name })}
                  onClick={() =>
                    remove.mutate(view.id, {
                      onSuccess: () =>
                        toast.success(t('shortcuts.views.deleted', { name: view.name })),
                      onError: failed,
                    })
                  }
                >
                  <Trash2 className="size-4" aria-hidden />
                </Button>
              </li>
            ))}
          </ul>
        )}
      </DialogContent>
    </Dialog>
  );
}
