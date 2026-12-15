import { useCallback, useState } from 'react';

/** Nom de l'en-tête tel que le déclare openapi.yaml sur les opérations concernées. */
export const IDEMPOTENCY_HEADER = 'Idempotency-Key';

/** Le backend accepte 8 à 128 caractères parmi lettres, chiffres, - _ . : ; un UUID convient. */
export function createIdempotencyKey(): string {
  return crypto.randomUUID();
}

/**
 * Une clé par intention de l'utilisateur (R23) : elle reste la même tant qu'il renvoie la même demande
 * (double clic, nouvel essai après une panne), et se renouvelle avec `renew` après un succès
 * ou quand la saisie change.
 *
 * Utilisation : `api.POST(path, { params: { header: { 'Idempotency-Key': key } }, body })`.
 */
export function useIdempotencyKey(): { key: string; renew: () => void } {
  const [key, setKey] = useState(createIdempotencyKey);
  const renew = useCallback(() => setKey(createIdempotencyKey()), []);
  return { key, renew };
}
