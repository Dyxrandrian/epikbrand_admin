import { useRef } from 'react';
import { createIdempotencyKey } from '@/api/idempotency';

/**
 * Clé d'idempotence d'un geste financier (R23) : la même tant que l'utilisateur renvoie la même
 * demande (double clic, nouvel essai après une panne réseau), une nouvelle dès que la saisie change
 * (le serveur refuse une clé réutilisée avec un autre corps : IDEMPOTENCY_KEY_REUSED).
 * Le dialogue est démonté à la fermeture : chaque ouverture repart d'une clé neuve.
 */
export function useIntentKey() {
  const current = useRef<{ body: string; key: string } | null>(null);
  return (body: unknown): string => {
    const serialized = JSON.stringify(body ?? null);
    if (current.current?.body !== serialized) {
      current.current = { body: serialized, key: createIdempotencyKey() };
    }
    return current.current.key;
  };
}
