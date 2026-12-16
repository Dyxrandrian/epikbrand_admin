/** Format des touches du serveur : `mod+k`, `g t` (séquence de deux frappes), `?`. */

const IS_MAC = typeof navigator === 'object' && /Mac|iPod|iPhone|iPad/.test(navigator.platform);

/**
 * `mod+k` → `$mod+k` (tinykeys) ; `?` → `[Shift]+?` (la touche demande Maj selon le clavier,
 * AZERTY compris) ; les séquences `g t` restent telles quelles.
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
        if (lower === 'space') return '␣';
        return part.length === 1 ? part.toUpperCase() : capitalize(part);
      }),
    );
}

const MODIFIER_KEYS = new Set(['Control', 'Meta', 'Alt', 'Shift', 'AltGraph', 'CapsLock', 'Dead']);

/**
 * Une frappe au format du serveur, ou `null` pour une touche seule de modification.
 * Ctrl et ⌘ deviennent `mod` ; Maj n'est notée que devant une lettre ou un chiffre
 * (un symbole comme `?` la contient déjà).
 */
export function pressFromEvent(event: KeyboardEvent | React.KeyboardEvent): string | null {
  if (MODIFIER_KEYS.has(event.key)) return null;
  let key = event.key === ' ' ? 'space' : event.key;
  if (key.length === 1) key = key.toLowerCase();
  else key = key.toLowerCase();
  const parts: string[] = [];
  if (event.ctrlKey || event.metaKey) parts.push('mod');
  if (event.altKey) parts.push('alt');
  if (event.shiftKey && /^[a-z0-9]$/.test(key)) parts.push('shift');
  return [...parts, key].join('+');
}
