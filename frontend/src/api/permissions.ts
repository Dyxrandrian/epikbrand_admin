import { OPERATION_ROLES, PLATFORM_OPERATIONS, ROLES } from './permissions.generated';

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
  /** GET /clients : « Les filtres archived et has_unpaid_invoices sont réservés aux administrateurs et managers » ; fiche d'un client archivé aussi. */
  'clients.archived': ['admin', 'manager'],
  /** PATCH et DELETE /interactions/{id} : l'auteur, ou un admin ou manager (InteractionService). */
  'interactions.any': ['admin', 'manager'],
  /** DELETE /files/{id} : pièce jointe et reçu supprimables par l'auteur, ou un admin ou manager (FileService.assertCanDelete). */
  'files.any': ['admin', 'manager'],
  /** GET /projects : « Un collaborateur ne voit que les projets où il est assigné à une tâche » ; budget, rentabilité et archivés réservés à admin et manager (ProjectService). */
  'projects.all': ['admin', 'manager'],
  /** PATCH /tasks/{id} et PATCH /tasks/{id}/move : « Collaborateur : statut et description de ses tâches assignées uniquement » ; titre, priorité, dates, responsables, étiquettes et archivés réservés (TaskService). */
  'tasks.manage': ['admin', 'manager'],
  /** DELETE /task-comments/{id} : « Son auteur, ou un admin ». */
  'task_comments.any': ['admin'],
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

const PLATFORM = new Set<string>(PLATFORM_OPERATIONS);

/** Opération de la console du super-administrateur (`x-platform` dans le contrat). */
export const isPlatformOperation = (permission: Permission): boolean => PLATFORM.has(permission);

/**
 * La personne a-t-elle ce droit ? Source unique : les `x-roles` du contrat, `x-platform` pour la console
 * du super-administrateur, et les règles fines ci-dessus (R17). Sert à masquer ce qui est interdit ;
 * le serveur reste seul juge et peut répondre 403 ou 404 (R16).
 */
export function can(
  role: string | null | undefined,
  permission: Permission,
  platformAdmin = false,
): boolean {
  if (isPlatformOperation(permission)) return platformAdmin;
  if (!isRole(role)) return false;
  return rolesFor(permission).includes(role);
}
