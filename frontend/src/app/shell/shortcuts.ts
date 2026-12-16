import { useEffect } from 'react';
import { tinykeys, type KeybindingsMap } from 'tinykeys';
import { toKeybinding, type Shortcut } from '@/features/shortcuts';

export { displayKeys, toKeybinding } from '@/features/shortcuts';
export { useShortcuts, type Shortcut } from '@/features/shortcuts';

function isEditable(target: EventTarget | null): boolean {
  return (
    target instanceof HTMLElement &&
    (target.isContentEditable || target.matches('input, select, textarea'))
  );
}

/**
 * Branche les raccourcis du serveur sur des gestes de l'interface. Une action sans geste connu est ignorée.
 * Dans un champ de saisie, seuls les raccourcis avec Ctrl/⌘ restent actifs, pour ne pas gêner la frappe.
 */
export function useKeyboardShortcuts(
  shortcuts: readonly Shortcut[],
  handlers: Readonly<Record<string, () => void>>,
) {
  useEffect(() => {
    const bindings: KeybindingsMap = {};
    for (const shortcut of shortcuts) {
      const handler = handlers[shortcut.action];
      if (!handler) continue;
      bindings[toKeybinding(shortcut.keys)] = (event) => {
        event.preventDefault();
        handler();
      };
    }
    return tinykeys(window, bindings, {
      ignore: (event) =>
        event.repeat ||
        event.isComposing ||
        (isEditable(event.target) && !event.ctrlKey && !event.metaKey),
    });
  }, [shortcuts, handlers]);
}
