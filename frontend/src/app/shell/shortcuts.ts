import { useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { tinykeys, type KeybindingsMap } from 'tinykeys';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrapPage } from '@/api/unwrap';
import { shellKeys } from './counters';

type ShortcutEntry = components['schemas']['ShortcutEntry'];

export interface Shortcut {
  action: string;
  label: string;
  /** Format du serveur : `mod+k`, `g t` (séquence), `?`. */
  keys: string;
}

const IS_MAC = typeof navigator === 'object' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

async function fetchShortcuts(): Promise<Shortcut[]> {
  const { items } = unwrapPage(await api.GET('/me/shortcuts'));
  return items.flatMap((entry: ShortcutEntry) =>
    entry.action && entry.keys
      ? [{ action: entry.action, label: entry.label ?? entry.action, keys: entry.keys }]
      : [],
  );
}

/** Raccourcis de la personne connectée : valeurs par défaut du serveur et personnalisations. */
export function useShortcuts() {
  return useQuery({
    queryKey: shellKeys.shortcuts(),
    queryFn: fetchShortcuts,
    staleTime: 10 * 60_000,
  });
}

/**
 * `mod+k` → `$mod+k` ; `?` → `[Shift]+?` (la touche demande Maj selon le clavier, AZERTY compris) ;
 * les séquences `g t` restent telles quelles.
 */
export function toKeybinding(keys: string): string {
  return keys
    .trim()
    .split(/\s+/)
    .map((press) => {
      const parts = press.split('+');
      const key = parts.pop() ?? '';
      const modifiers = parts.map((part) =>
        part.toLowerCase() === 'mod' ? '$mod' : capitalize(part),
      );
      if (key.length === 1 && !/[a-z0-9]/i.test(key)) modifiers.push('[Shift]');
      return [...modifiers, key].join('+');
    })
    .join(' ');
}

function capitalize(value: string): string {
  return value.charAt(0).toUpperCase() + value.slice(1).toLowerCase();
}

/** Découpe pour l'affichage : `mod+k` → [['⌘', 'K']] ; `g t` → [['G'], ['T']]. */
export function displayKeys(keys: string): string[][] {
  return keys
    .trim()
    .split(/\s+/)
    .map((press) =>
      press.split('+').map((part) => {
        const lower = part.toLowerCase();
        if (lower === 'mod') return IS_MAC ? '⌘' : 'Ctrl';
        if (lower === 'shift') return IS_MAC ? '⇧' : 'Maj';
        if (lower === 'alt') return IS_MAC ? '⌥' : 'Alt';
        return part.length === 1 ? part.toUpperCase() : part;
      }),
    );
}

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
