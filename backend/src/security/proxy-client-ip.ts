import { createHash, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { normalizeIp } from './ip.js';

/** En-têtes posés par le relais Cloudflare (frontend/functions/api/[[path]].ts). */
export const PROXY_SECRET_HEADER = 'x-proxy-secret';
export const PROXY_CLIENT_IP_HEADER = 'x-proxy-client-ip';

const digest = (value: string): Buffer => createHash('sha256').update(value).digest();

/**
 * Adresse réelle du visiteur quand l'API est derrière le relais `/api` du frontend. Sans cela, tous
 * les visiteurs auraient l'adresse du relais : ils partageraient les limites de débit (10 connexions
 * par minute) et le journal d'audit serait faux.
 * L'adresse n'est crue que si le relais prouve son identité par le secret partagé : sinon n'importe
 * qui pourrait choisir son adresse et contourner les limites.
 */
export function proxyClientIp(secret: string) {
  const expected = digest(secret);
  return (request: Request, _response: Response, next: NextFunction): void => {
    const given = request.headers[PROXY_SECRET_HEADER];
    const clientIp = request.headers[PROXY_CLIENT_IP_HEADER];
    // Jamais transmis plus loin (journaux, gestionnaires).
    delete request.headers[PROXY_SECRET_HEADER];
    if (typeof given === 'string' && typeof clientIp === 'string') {
      const ip = normalizeIp(clientIp);
      if (ip && timingSafeEqual(digest(given), expected)) {
        Object.defineProperty(request, 'ip', { value: ip, configurable: true });
      }
    }
    next();
  };
}
