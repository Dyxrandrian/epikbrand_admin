import { Injectable } from '@nestjs/common';
import type { UpdateShortcutsDto } from '../../dto/shortcuts/keyboard-shortcuts.dto.js';
import {
  BusinessRuleException,
  ErrorCode,
  ResourceNotFoundException,
  ValidationFailedException,
} from '../../exceptions/index.js';
import type { ErrorDetail } from '../../exceptions/index.js';
import { ShortcutPreferencesRepository } from '../../repository/shortcut-preferences.repository.js';
import { isManagerOrAdmin } from '../../security/index.js';
import type { AuthenticatedUser } from '../../security/index.js';
import { SHORTCUT_ACTIONS, normalizeKeys } from './shortcut-catalog.js';
import type { ShortcutAction } from './shortcut-catalog.js';

const MAX_CHANGES = 40;

@Injectable()
export class KeyboardShortcutsService {
  constructor(private readonly prefs: ShortcutPreferencesRepository) {}

  async list(viewer: AuthenticatedUser) {
    return this.view(this.available(viewer), await this.prefs.get(viewer.id));
  }

  /** Les touches de chaque action : valeur par défaut, ou personnalisation de l'utilisateur. */
  async update(viewer: AuthenticatedUser, dto: UpdateShortcutsDto) {
    const specs = this.available(viewer);
    const known = new Map(specs.map((spec) => [spec.action, spec]));
    const stored = await this.prefs.get(viewer.id);

    const entries = Object.entries(dto.shortcuts);
    if (entries.length === 0 || entries.length > MAX_CHANGES) {
      throw new ValidationFailedException([
        { field: 'shortcuts', reason: 'invalidShortcuts', message: `shortcuts doit contenir de 1 à ${MAX_CHANGES} actions.` },
      ]);
    }

    // Personnalisations actuelles, limitées aux actions de ce rôle
    const overrides = new Map<string, string>();
    for (const spec of specs) {
      const value = stored[spec.action];
      if (typeof value === 'string') overrides.set(spec.action, value);
    }

    const upserts: Record<string, string> = {};
    const removals: string[] = [];
    const problems: ErrorDetail[] = [];

    for (const [action, value] of entries) {
      const spec = known.get(action);
      if (!spec) {
        problems.push({ field: `shortcuts.${action}`, reason: 'unknownAction', message: "Action inconnue ou indisponible pour votre rôle." });
        continue;
      }
      if (value === null) {
        overrides.delete(action);
        removals.push(action);
        continue;
      }
      const keys = typeof value === 'string' ? normalizeKeys(value) : null;
      if (!keys) {
        problems.push({ field: `shortcuts.${action}`, reason: 'invalidKeys', message: 'Touches invalides (exemples : mod+k, shift+n, g n).' });
        continue;
      }
      if (keys === spec.keys) {
        overrides.delete(action); // identique au défaut : rien à stocker
        removals.push(action);
      } else {
        overrides.set(action, keys);
        upserts[action] = keys;
      }
    }
    if (problems.length > 0) throw new ValidationFailedException(problems);

    this.assertNoConflict(specs, overrides);
    await this.prefs.apply(viewer.id, upserts, removals);
    return this.list(viewer);
  }

  async reset(viewer: AuthenticatedUser) {
    await this.prefs.reset(viewer.id);
    return this.list(viewer);
  }

  /** Idempotent : remettre à son défaut une action non personnalisée ne change rien. */
  async resetOne(viewer: AuthenticatedUser, action: string): Promise<void> {
    if (!this.available(viewer).some((spec) => spec.action === action)) {
      throw new ResourceNotFoundException('Raccourci');
    }
    await this.prefs.apply(viewer.id, {}, [action]);
  }

  // ---------- Outils internes ----------

  private available(viewer: AuthenticatedUser): readonly ShortcutAction[] {
    const managers = isManagerOrAdmin(viewer);
    return SHORTCUT_ACTIONS.filter((spec) => managers || !spec.managersOnly);
  }

  private view(specs: readonly ShortcutAction[], stored: Record<string, unknown>) {
    return specs.map((spec) => {
      const custom = stored[spec.action];
      const keys = typeof custom === 'string' ? custom : spec.keys;
      return {
        action: spec.action,
        label: spec.label,
        default_keys: spec.keys,
        keys,
        is_custom: keys !== spec.keys,
      };
    });
  }

  /** Deux actions ne partagent pas les mêmes touches, et une touche seule n'ouvre pas la séquence d'une autre. */
  private assertNoConflict(specs: readonly ShortcutAction[], overrides: Map<string, string>): void {
    const effective = new Map(specs.map((spec) => [spec.action, overrides.get(spec.action) ?? spec.keys]));

    const byKeys = new Map<string, string>();
    for (const [action, keys] of effective) {
      const other = byKeys.get(keys);
      if (other) {
        throw new BusinessRuleException(
          `Les touches « ${keys} » sont déjà utilisées par l'action « ${other} ».`,
          ErrorCode.SHORTCUT_CONFLICT,
          { keys, actions: [other, action] },
        );
      }
      byKeys.set(keys, action);
    }
    for (const [action, keys] of effective) {
      if (!keys.includes(' ')) continue;
      const first = keys.split(' ')[0];
      const other = byKeys.get(first);
      if (other) {
        throw new BusinessRuleException(
          `« ${first} » est déjà utilisée seule par l'action « ${other} » : elle ne peut pas commencer la séquence « ${keys} ».`,
          ErrorCode.SHORTCUT_CONFLICT,
          { keys, actions: [other, action] },
        );
      }
    }
  }
}