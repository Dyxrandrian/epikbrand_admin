import { Fragment } from 'react';
import { useTranslation } from 'react-i18next';
import { LoadingState } from '@/components/states/loading-state';
import { ErrorState } from '@/components/states/error-state';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { displayKeys, useShortcuts } from './shortcuts';
import { useShellUi } from './ui-store';

function Keys({ keys }: { keys: string }) {
  const { t } = useTranslation();
  return (
    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
      {displayKeys(keys).map((press, index) => (
        <Fragment key={index}>
          {index > 0 ? <span>{t('shortcutsHelp.then')}</span> : null}
          {press.map((key) => (
            <kbd
              key={key}
              className="min-w-5 rounded border border-border bg-muted px-1.5 py-0.5 text-center font-sans text-foreground"
            >
              {key}
            </kbd>
          ))}
        </Fragment>
      ))}
    </span>
  );
}

/** Liste des raccourcis actifs : ceux du serveur qui ont un geste dans l'interface. */
export function ShortcutsHelp({ activeActions }: { activeActions: ReadonlySet<string> }) {
  const { t } = useTranslation();
  const open = useShellUi((s) => s.shortcutsHelpOpen);
  const setOpen = useShellUi((s) => s.setShortcutsHelpOpen);
  const shortcuts = useShortcuts();
  const active = shortcuts.data?.filter((s) => activeActions.has(s.action)) ?? [];

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>{t('shortcutsHelp.title')}</DialogTitle>
          <DialogDescription>{t('shortcutsHelp.description')}</DialogDescription>
        </DialogHeader>
        {shortcuts.isPending ? <LoadingState rows={4} /> : null}
        {shortcuts.isError ? (
          <ErrorState error={shortcuts.error} onRetry={() => void shortcuts.refetch()} />
        ) : null}
        {shortcuts.isSuccess ? (
          active.length === 0 ? (
            <p className="text-sm text-muted-foreground">{t('shortcutsHelp.empty')}</p>
          ) : (
            <ul className="max-h-[60vh] divide-y divide-border overflow-y-auto">
              {active.map((shortcut) => (
                <li
                  key={shortcut.action}
                  className="flex items-center justify-between gap-4 py-2 text-sm"
                >
                  <span className="text-foreground">{shortcut.label}</span>
                  <Keys keys={shortcut.keys} />
                </li>
              ))}
            </ul>
          )
        ) : null}
      </DialogContent>
    </Dialog>
  );
}
