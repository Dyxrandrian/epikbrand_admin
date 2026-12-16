import { Fragment, useState } from 'react';
import { RotateCcw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { toast } from 'sonner';
import { isApiError } from '@/api/api-error';
import { Page } from '@/components/page';
import { ConfirmDialog } from '@/components/data/confirm-dialog';
import { ErrorState } from '@/components/states/error-state';
import { LoadingState } from '@/components/states/loading-state';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { displayKeys, pressFromEvent } from './keys';
import { useResetShortcuts, useShortcuts, useUpdateShortcut, type Shortcut } from './shortcuts-api';

export function KeyCaps({ keys }: { keys: string }) {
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

/** Groupes du catalogue, d'après le préfixe de l'action. */
const GROUPS = [
  { id: 'general', match: (action: string) => !/^(go|new)_/.test(action) },
  { id: 'go', match: (action: string) => action.startsWith('go_') },
  { id: 'new', match: (action: string) => action.startsWith('new_') },
] as const;

/** Réglage des raccourcis clavier : modifier, revenir à la valeur par défaut, tout réinitialiser. */
export function ShortcutsSettingsPage() {
  const { t } = useTranslation();
  const shortcuts = useShortcuts();
  const reset = useResetShortcuts();
  const [confirmReset, setConfirmReset] = useState(false);
  const customCount = shortcuts.data?.filter((s) => s.isCustom).length ?? 0;

  return (
    <Page
      title={t('shortcuts.settings.title')}
      description={t('shortcuts.settings.description')}
      actions={
        <Button
          variant="outline"
          disabled={customCount === 0 || reset.isPending}
          onClick={() => setConfirmReset(true)}
        >
          <RotateCcw aria-hidden />
          {t('shortcuts.settings.resetAll')}
        </Button>
      }
    >
      {shortcuts.isPending ? <LoadingState rows={8} /> : null}
      {shortcuts.isError ? (
        <ErrorState error={shortcuts.error} onRetry={() => void shortcuts.refetch()} />
      ) : null}
      {shortcuts.data ? (
        <div className="space-y-6">
          {GROUPS.map((group) => {
            const items = shortcuts.data.filter((s) => group.match(s.action));
            if (items.length === 0) return null;
            return (
              <section
                key={group.id}
                aria-labelledby={`shortcuts-${group.id}`}
                className="rounded-xl border border-border bg-card"
              >
                <h2
                  id={`shortcuts-${group.id}`}
                  className="border-b border-border px-4 py-3 text-sm font-semibold"
                >
                  {t(`shortcuts.settings.groups.${group.id}` as const)}
                </h2>
                <ul className="divide-y divide-border">
                  {items.map((shortcut) => (
                    <ShortcutRow key={shortcut.action} shortcut={shortcut} />
                  ))}
                </ul>
              </section>
            );
          })}
          <p className="text-xs text-muted-foreground">{t('shortcuts.settings.note')}</p>
        </div>
      ) : null}
      <ConfirmDialog
        open={confirmReset}
        onOpenChange={setConfirmReset}
        title={t('shortcuts.settings.resetAllTitle')}
        description={t('shortcuts.settings.resetAllDescription', { count: customCount })}
        confirmLabel={t('shortcuts.settings.resetAll')}
        onConfirm={() =>
          reset.mutate(undefined, {
            onSuccess: () => {
              toast.success(t('shortcuts.settings.resetAllDone'));
              setConfirmReset(false);
            },
            onError: () => toast.error(t('shortcuts.settings.error')),
          })
        }
      />
    </Page>
  );
}

function ShortcutRow({ shortcut }: { shortcut: Shortcut }) {
  const { t } = useTranslation();
  const update = useUpdateShortcut();
  const [recording, setRecording] = useState(false);
  const [presses, setPresses] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const errorId = `shortcut-error-${shortcut.action}`;

  const stop = () => {
    setRecording(false);
    setPresses([]);
  };

  const save = (keys: string | null) =>
    update.mutate(
      { action: shortcut.action, keys },
      {
        onSuccess: () => {
          setError(null);
          stop();
          toast.success(
            keys === null
              ? t('shortcuts.settings.restored', { label: shortcut.label })
              : t('shortcuts.settings.saved', { label: shortcut.label }),
          );
        },
        onError: (err) => {
          if (isApiError(err) && err.is('SHORTCUT_CONFLICT')) {
            setError(t('shortcuts.settings.conflict'));
          } else {
            setError(isApiError(err) ? err.message : t('shortcuts.settings.error'));
          }
        },
      },
    );

  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
      <span className="min-w-0 flex-1 text-sm">
        {shortcut.label}
        {shortcut.isCustom ? (
          <span className="ml-2 text-xs text-muted-foreground">
            {t('shortcuts.settings.customized')}
          </span>
        ) : null}
      </span>
      {recording ? (
        <div className="flex flex-wrap items-center gap-2">
          <Input
            ref={(element) => element?.focus()}
            readOnly
            value=""
            placeholder={presses.length ? '' : t('shortcuts.settings.pressKeys')}
            aria-label={t('shortcuts.settings.recordLabel', { label: shortcut.label })}
            aria-describedby={error ? errorId : undefined}
            className="h-8 w-44 text-xs"
            onKeyDown={(event) => {
              if (event.key === 'Tab') return;
              event.preventDefault();
              if (event.key === 'Escape') return stop();
              if (event.key === 'Backspace') return setPresses([]);
              if (event.key === 'Enter' && presses.length) return save(presses.join(' '));
              const press = pressFromEvent(event);
              if (!press) return;
              // Une séquence compte deux frappes au plus ; une frappe avec Ctrl/⌘ reste seule.
              setPresses((current) =>
                current.length >= 2 || press.startsWith('mod') || current[0]?.startsWith('mod')
                  ? [press]
                  : [...current, press],
              );
            }}
          />
          {presses.length ? <KeyCaps keys={presses.join(' ')} /> : null}
          <Button
            size="sm"
            disabled={!presses.length || update.isPending}
            onClick={() => save(presses.join(' '))}
          >
            {t('actions.save')}
          </Button>
          <Button size="sm" variant="ghost" onClick={stop}>
            {t('actions.cancel')}
          </Button>
        </div>
      ) : (
        <div className="flex items-center gap-2">
          <KeyCaps keys={shortcut.keys} />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              setError(null);
              setRecording(true);
            }}
          >
            {t('shortcuts.settings.change')}
          </Button>
          {shortcut.isCustom ? (
            <Button
              size="sm"
              variant="ghost"
              disabled={update.isPending}
              onClick={() => save(null)}
              aria-label={t('shortcuts.settings.restore', { label: shortcut.label })}
              title={t('shortcuts.settings.restoreDefault', {
                keys: displayKeys(shortcut.defaultKeys)
                  .map((p) => p.join('+'))
                  .join(' '),
              })}
            >
              <RotateCcw aria-hidden />
            </Button>
          ) : null}
        </div>
      )}
      {error ? (
        <p id={errorId} role="alert" className="basis-full text-sm text-destructive">
          {error}
        </p>
      ) : null}
    </li>
  );
}
