/** Point d'entrée public de l'authentification : les autres parties de l'application n'importent que d'ici (R2). */
export { canCurrentUser, isAuthenticated, useAuthStore, useCan } from './auth-store';
export type { Profile } from './auth-store';
export { reloadProfile, signOut } from './session';
