import { create } from 'zustand';
import { env } from '@/config/env';

/**
 * État de la liaison avec le serveur, pour le bandeau « Connexion perdue ».
 * - `offline` : le navigateur n'a plus de réseau ;
 * - `unreachable` : le réseau est là mais l'API ne répond plus (panne, redémarrage, coupure du proxy).
 */
export type Connectivity = 'online' | 'offline' | 'unreachable';

interface ConnectivityState {
  status: Connectivity;
  /** Vrai quelques secondes après le retour de la liaison (« Connexion rétablie »). */
  restored: boolean;
  /** Vérification manuelle en cours (bouton « Réessayer »). */
  checking: boolean;
}

export const useConnectivity = create<ConnectivityState>(() => ({
  status: typeof navigator !== 'undefined' && !navigator.onLine ? 'offline' : 'online',
  restored: false,
  checking: false,
}));

const RESTORED_MS = 4000;
let restoredTimer: ReturnType<typeof setTimeout> | null = null;

const PROBE_MS = 10_000;
let probe: ReturnType<typeof setTimeout> | null = null;
const listeners = new Set<() => void>();

/** Appelé au retour de la liaison (relance des requêtes en échec, par exemple). */
export function onConnectivityRestored(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function set(status: Connectivity) {
  const previous = useConnectivity.getState().status;
  if (previous === status) return;
  if (restoredTimer) clearTimeout(restoredTimer);
  restoredTimer = null;
  useConnectivity.setState({ status, restored: status === 'online', checking: false });
  if (status === 'online') {
    restoredTimer = setTimeout(() => useConnectivity.setState({ restored: false }), RESTORED_MS);
  }
  if (status === 'unreachable') schedule();
  if (status === 'online') for (const listener of listeners) listener();
}

/** Tant que l'API reste injoignable, on la sonde de temps en temps (route publique, sans jeton). */
function schedule() {
  if (probe) return;
  probe = setTimeout(() => {
    probe = null;
    if (useConnectivity.getState().status !== 'unreachable') return;
    fetch(`${env.apiUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
      .then((response) => (response.ok ? reportReachable() : schedule()))
      .catch(() => schedule());
  }, PROBE_MS);
}

/** Réponses d'une passerelle sans application derrière (proxy, hébergeur) : l'API est tombée. */
export const GATEWAY_DOWN: ReadonlySet<number> = new Set([502, 503, 504]);

/** Le transport a reçu une réponse : le serveur est joignable. */
export function reportReachable() {
  if (useConnectivity.getState().status !== 'online') set('online');
}

/** Le transport n'a pas obtenu de réponse (réseau ou délai dépassé). */
export function reportUnreachable() {
  set(navigator.onLine ? 'unreachable' : 'offline');
}

/** Nouvelle tentative immédiate, depuis le bouton du bandeau. */
export function retryNow() {
  if (probe) clearTimeout(probe);
  probe = null;
  useConnectivity.setState({ checking: true });
  fetch(`${env.apiUrl}/health`, { cache: 'no-store', signal: AbortSignal.timeout(5000) })
    .then((response) => (response.ok ? reportReachable() : reportUnreachable()))
    .catch(() => reportUnreachable())
    .finally(() => {
      useConnectivity.setState({ checking: false });
      if (useConnectivity.getState().status === 'unreachable') schedule();
    });
}

if (typeof window !== 'undefined') {
  window.addEventListener('offline', () => set('offline'));
  // Le réseau revient : on vérifie que l'API répond avant d'annoncer « rétablie ».
  window.addEventListener('online', () => retryNow());
}
