/**
 * Point de contact entre le client HTTP et la session.
 * La couche API ne connaît pas la fonctionnalité d'authentification (R2) : celle-ci s'y branche
 * au démarrage avec `configureAuth`.
 */
export interface AuthHooks {
  /** Jeton d'accès courant, gardé en mémoire uniquement (R10). */
  getAccessToken: () => string | null;
  /** Renouvelle les jetons ; `false` si la session ne peut pas être prolongée. */
  refresh: () => Promise<boolean>;
  /** Appelé quand un renouvellement échoue : la session est terminée. */
  onSessionExpired: () => void;
}

let hooks: AuthHooks | null = null;
let inflight: Promise<boolean> | null = null;

export function configureAuth(next: AuthHooks): void {
  hooks = next;
}

export function getAccessToken(): string | null {
  return hooks?.getAccessToken() ?? null;
}

/**
 * Un seul renouvellement à la fois : toutes les requêtes en échec attendent le même (R11).
 * Ne lève jamais : une erreur vaut un échec.
 */
export function refreshSession(): Promise<boolean> {
  if (!hooks) return Promise.resolve(false);
  const { refresh } = hooks;
  inflight ??= refresh()
    .catch(() => false)
    .finally(() => {
      inflight = null;
    });
  return inflight;
}

export function notifySessionExpired(): void {
  hooks?.onSessionExpired();
}
