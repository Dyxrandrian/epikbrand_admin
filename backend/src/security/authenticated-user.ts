import type { Request } from 'express';
import type { UserRole } from '../enums/app.enums.js';

export interface AuthenticatedUser {
  id: string;
  companyId: string;
  role: UserRole;
  name: string;
  email: string;
  /** Super-administrateur de la plateforme (console des entreprises). */
  isPlatformAdmin?: boolean;
}

export interface AuthenticatedRequest extends Request {
  user?: AuthenticatedUser;
  /** Expiration du jeton d'accès utilisé (ms depuis 1970). */
  tokenExpiresAt?: number;
}

/** Contenu du jeton d'accès : uniquement l'utilisateur et l'entreprise. */
export interface AccessTokenPayload {
  sub: string;
  cid: string;
  /** Posé par la signature (secondes depuis 1970), lu à la vérification. */
  exp?: number;
}