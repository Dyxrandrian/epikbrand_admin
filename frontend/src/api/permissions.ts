import { OPERATION_ROLES, ROLES } from './permissions.generated';

export type Role = (typeof ROLES)[number];
/** « MÉTHODE /chemin » tel qu'écrit dans openapi.yaml, ex. `GET /invoices`. */
export type OperationKey = keyof typeof OPERATION_ROLES;

/**
 * Droits fins que le contrat ne décrit qu'en texte (pas de `x-roles` propre). Ils restent dans cette
 * table unique (R17) et chacun cite sa source. Demande backend notée (R40) : les exposer dans openapi.yaml.
 */
const FINE_RULES = {
  /** GET /users : « Admin et manager : fiche complète ; un collaborateur voit l'annuaire » ; filtres role et is_active réservés. */
  'users.full_list': ['admin', 'manager'],
} as const satisfies Record<string, readonly Role[]>;

export type FineRule = keyof typeof FINE_RULES;
export type Permission = OperationKey | FineRule;

export function isRole(value: unknown): value is Role {
  return typeof value === 'string' && (ROLES as readonly string[]).includes(value);
}

function rolesFor(permission: Permission): readonly string[] {
  return permission in FINE_RULES
    ? FINE_RULES[permission as FineRule]
    : OPERATION_ROLES[permission as OperationKey];
}

/**
 * Le rôle a-t-il ce droit ? Source unique : les `x-roles` du contrat et les règles fines ci-dessus (R17).
 * Sert à masquer ce qui est interdit ; le serveur reste seul juge et peut répondre 403 ou 404 (R16).
 */
export function can(role: string | null | undefined, permission: Permission): boolean {
  if (!isRole(role)) return false;
  return rolesFor(permission).includes(role);
}
