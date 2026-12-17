import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { CookieOptions, Request, Response } from 'express';
import { API_PREFIX } from '../../config/api-prefix.js';
import { workspaceFrom } from '../../security/workspace.js';

export type CookieSameSite = 'strict' | 'lax' | 'none';

const COOKIE_NAME = 'epikbrand_rt';

/**
 * Un cookie par espace : ouvrir deux sous-domaines dans le même navigateur donne deux sessions
 * distinctes, même quand l'API est servie depuis une seule adresse.
 */
function cookieName(request: Request | undefined): string {
  const workspace = request ? workspaceFrom(request.headers) : null;
  return workspace ? `${COOKIE_NAME}_${workspace}` : COOKIE_NAME;
}

/**
 * Le jeton de rafraîchissement voyage uniquement dans un cookie httpOnly : le JavaScript du
 * navigateur ne peut ni le lire ni le voler. Le cookie n'est envoyé qu'aux routes /auth.
 */
@Injectable()
export class RefreshCookieService {
  private readonly options: CookieOptions;

  constructor(config: ConfigService) {
    const production = config.get<string>('NODE_ENV') === 'production';
    const sameSite = (config.get<string>('REFRESH_COOKIE_SAMESITE') ||
      'strict') as CookieSameSite;
    const secureSetting = config.get<string>('REFRESH_COOKIE_SECURE');
    const secure = secureSetting ? secureSetting === 'true' : production;
    const ttlDays = Number(config.get('REFRESH_TOKEN_TTL_DAYS') || 30);

    this.options = {
      httpOnly: true,
      secure,
      sameSite,
      path: `/${API_PREFIX}/auth`,
      maxAge: ttlDays * 86_400_000,
    };
  }

  set(response: Response, token: string): void {
    response.cookie(cookieName(response.req), token, this.options);
  }

  clear(response: Response): void {
    // Mêmes attributs qu'à la pose, sans durée : sinon le navigateur ne l'efface pas.
    const { httpOnly, secure, sameSite, path } = this.options;
    response.clearCookie(cookieName(response.req), { httpOnly, secure, sameSite, path });
  }

  /** Lit le cookie dans l'en-tête brut (pas besoin de cookie-parser pour un seul cookie). */
  read(request: Request): string | null {
    const header = request.headers.cookie;
    if (!header) return null;
    const name = cookieName(request);
    for (const part of header.split(';')) {
      const index = part.indexOf('=');
      if (index === -1) continue;
      if (part.slice(0, index).trim() !== name) continue;
      const value = part.slice(index + 1).trim();
      try {
        return value ? decodeURIComponent(value) : null;
      } catch {
        return null;
      }
    }
    return null;
  }
}
