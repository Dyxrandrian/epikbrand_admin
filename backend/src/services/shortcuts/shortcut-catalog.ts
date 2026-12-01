export interface ShortcutAction {
  action: string;
  label: string;
  /** Touches par défaut : « mod+k » (Ctrl ou ⌘) ou une séquence de deux touches « g n ». */
  keys: string;
  managersOnly: boolean;
}

export const SHORTCUT_ACTIONS: readonly ShortcutAction[] = [
  { action: 'open_search', label: 'Ouvrir la recherche', keys: 'mod+k', managersOnly: false },
  { action: 'open_quick_actions', label: 'Ouvrir les actions rapides', keys: 'mod+j', managersOnly: false },
  { action: 'toggle_help', label: 'Afficher les raccourcis', keys: '?', managersOnly: false },

  { action: 'go_notifications', label: 'Aller aux notifications', keys: 'g n', managersOnly: false },
  { action: 'go_dashboard', label: 'Aller au tableau de bord', keys: 'g d', managersOnly: false },
  { action: 'go_tasks', label: 'Aller aux tâches', keys: 'g t', managersOnly: false },
  { action: 'go_projects', label: 'Aller aux projets', keys: 'g p', managersOnly: false },
  { action: 'go_clients', label: 'Aller aux clients', keys: 'g c', managersOnly: false },
  { action: 'go_articles', label: 'Aller aux articles', keys: 'g a', managersOnly: false },
  { action: 'go_expenses', label: 'Aller aux dépenses', keys: 'g e', managersOnly: false },
  { action: 'go_leave', label: 'Aller aux congés', keys: 'g l', managersOnly: false },
  { action: 'go_invoices', label: 'Aller aux factures', keys: 'g i', managersOnly: true },

  { action: 'new_task', label: 'Nouvelle tâche', keys: 'c t', managersOnly: true },
  { action: 'new_client', label: 'Nouveau client', keys: 'c c', managersOnly: true },
  { action: 'new_project', label: 'Nouveau projet', keys: 'c p', managersOnly: true },
  { action: 'new_interaction', label: 'Nouvelle interaction', keys: 'c x', managersOnly: false },
  { action: 'new_quote', label: 'Nouveau devis', keys: 'c q', managersOnly: true },
  { action: 'new_invoice', label: 'Nouvelle facture', keys: 'c i', managersOnly: true },
  { action: 'new_expense', label: 'Nouvelle dépense', keys: 'c e', managersOnly: false },
  { action: 'new_leave_request', label: 'Nouvelle demande de congé', keys: 'c l', managersOnly: false },
  { action: 'new_training_request', label: 'Nouvelle demande de formation', keys: 'c f', managersOnly: false },
  { action: 'new_article', label: 'Nouvel article', keys: 'c a', managersOnly: true },
];

const MODIFIERS = ['mod', 'ctrl', 'alt', 'shift'];
const KEY = /^(?:[a-z0-9]|f(?:[1-9]|1[0-2])|enter|escape|space|tab|backspace|arrow(?:up|down|left|right)|[\/?,.;'=\-\[\]\\`])$/;

/** « Shift+Mod+K » devient « mod+shift+k » ; null si invalide (une séquence compte deux touches au plus). */
export function normalizeKeys(raw: string): string | null {
  const chords = raw.trim().toLowerCase().split(/\s+/);
  if (chords.length < 1 || chords.length > 2) return null;

  const out: string[] = [];
  for (const chord of chords) {
    const parts = chord.split('+');
    const key = parts.pop();
    if (!key || !KEY.test(key)) return null;

    const modifiers = [...new Set(parts)];
    if (modifiers.some((modifier) => !MODIFIERS.includes(modifier))) return null;
    modifiers.sort((a, b) => MODIFIERS.indexOf(a) - MODIFIERS.indexOf(b));
    out.push([...modifiers, key].join('+'));
  }
  return out.join(' ');
}