import { fetchEventSource } from '@microsoft/fetch-event-source';
import { z } from 'zod';
import { getAccessToken, notifySessionExpired, refreshSession } from '@/api/auth-bridge';
import { env } from '@/config/env';
import { workspaceHeaders } from '@/config/workspace';
import { NOTIFICATION_TYPES, type AppNotification } from './notifications-api';

/**
 * Flux temps réel des notifications (SSE via `fetch`, l'en-tête Authorization étant requis).
 *
 * - Un seul flux par navigateur : l'onglet qui obtient le verrou `navigator.locks` le tient et
 *   relaie chaque message aux autres onglets par BroadcastChannel. S'il se ferme, le verrou est
 *   libéré et un autre onglet prend le relais tout seul. Le serveur n'accepte que 5 flux par
 *   utilisateur : sans ce partage, le sixième onglet couperait le premier.
 * - Reconnexion : délai croissant (1 s → 30 s, avec une part de hasard pour ne pas revenir tous
 *   ensemble après une panne), remis à zéro après une connexion qui a tenu.
 * - Jeton : le serveur ferme le flux à son expiration (`token_expired`) ou répond 401 ; on
 *   renouvelle la session (même verrou que le client API) puis on rouvre avec le nouveau jeton.
 */

const LOCK_NAME = 'tupleo-notifications-stream';
const CHANNEL_NAME = 'tupleo-notifications';
const MIN_DELAY_MS = 1_000;
const MAX_DELAY_MS = 30_000;
/** Une connexion qui a tenu ce temps remet le compteur d'échecs à zéro. */
const STABLE_MS = 60_000;
/** Remplacé par une autre connexion (plus de 5 flux) : on laisse la place un moment. */
const REPLACED_DELAY_MS = 60_000;
const RATE_LIMITED_DELAY_MS = 60_000;
/** Renouvellements d'affilée sans parvenir à ouvrir : au-delà, on abandonne. */
const MAX_AUTH_RETRIES = 2;

export type StreamMessage =
  | { kind: 'notification'; notification: AppNotification; unread_count: number }
  | { kind: 'unread_count'; unread_count: number }
  /** Notification d'un type inconnu de cette version : on relit les listes. */
  | { kind: 'changed'; unread_count: number | null };

type Outcome =
  'dropped' | 'expired' | 'unauthorized' | 'forbidden' | 'rate_limited' | 'replaced' | 'closed';

/* ---------- Lecture des messages (R9 : forme vérifiée, jamais supposée) ---------- */

const notificationSchema = z.object({
  id: z.string(),
  type: z.enum(NOTIFICATION_TYPES),
  title: z.string(),
  content: z.string(),
  is_read: z.boolean(),
  read_at: z.string().nullable().optional(),
  redirect_url: z.string().nullable().optional(),
  created_at: z.string(),
});
const countSchema = z.object({ unread_count: z.number().int().nonnegative() });
const notificationEventSchema = countSchema.extend({ notification: notificationSchema });

const messageSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('notification'),
    notification: notificationSchema,
    unread_count: z.number(),
  }),
  z.object({ kind: z.literal('unread_count'), unread_count: z.number() }),
  z.object({ kind: z.literal('changed'), unread_count: z.number().nullable() }),
]);

function parseJson(data: string): unknown {
  try {
    return JSON.parse(data);
  } catch {
    return null;
  }
}

function readEvent(event: string, data: string): StreamMessage | null {
  const payload = parseJson(data);
  if (event === 'ready' || event === 'unread_count') {
    const parsed = countSchema.safeParse(payload);
    return parsed.success ? { kind: 'unread_count', unread_count: parsed.data.unread_count } : null;
  }
  if (event === 'notification') {
    const parsed = notificationEventSchema.safeParse(payload);
    if (parsed.success) return { kind: 'notification', ...parsed.data };
    const count = countSchema.safeParse(payload);
    return { kind: 'changed', unread_count: count.success ? count.data.unread_count : null };
  }
  return null;
}

/* ---------- Connexion ---------- */

class StreamStop extends Error {}

function sleep(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(done, ms);
    function done() {
      clearTimeout(timer);
      signal.removeEventListener('abort', done);
      resolve();
    }
    signal.addEventListener('abort', done, { once: true });
  });
}

function untilAborted(signal: AbortSignal): Promise<void> {
  return new Promise((resolve) => {
    if (signal.aborted) return resolve();
    signal.addEventListener('abort', () => resolve(), { once: true });
  });
}

function backoff(failures: number): number {
  const base = Math.min(MAX_DELAY_MS, MIN_DELAY_MS * 2 ** failures);
  return base / 2 + Math.random() * (base / 2);
}

/** Une connexion, du premier octet à la fermeture ; renvoie la raison de la fin. */
async function connectOnce(
  signal: AbortSignal,
  publish: (message: StreamMessage) => void,
): Promise<Outcome> {
  const token = getAccessToken();
  if (!token) return 'unauthorized';
  let outcome: Outcome = 'dropped';
  try {
    await fetchEventSource(`${env.apiUrl}/notifications/stream`, {
      signal,
      credentials: 'omit',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: 'text/event-stream',
        ...workspaceHeaders(),
      },
      // L'onglet meneur garde le flux même en arrière-plan : les autres comptent sur lui.
      openWhenHidden: true,
      onopen: async (response) => {
        const type = response.headers.get('content-type') ?? '';
        if (response.ok && type.startsWith('text/event-stream')) return;
        outcome =
          response.status === 401
            ? 'unauthorized'
            : response.status === 403
              ? 'forbidden'
              : response.status === 429
                ? 'rate_limited'
                : 'dropped';
        throw new StreamStop();
      },
      onmessage: (message) => {
        switch (message.event) {
          case 'token_expired':
            outcome = 'expired';
            return;
          case 'replaced':
            outcome = 'replaced';
            return;
          case 'closed':
            outcome = 'closed';
            return;
          default: {
            const parsed = readEvent(message.event, message.data);
            if (parsed) publish(parsed);
          }
        }
      },
      onclose: () => {
        throw new StreamStop();
      },
      // Jamais de reprise interne : la boucle ci-dessous choisit le délai et relit le jeton.
      onerror: (error: unknown) => {
        throw error;
      },
    });
  } catch {
    // La raison est dans `outcome` (coupure réseau : « dropped »).
  }
  return outcome;
}

/** Tient le flux jusqu'à l'arrêt demandé, une fermeture définitive ou la fin de session. */
async function runStream(
  signal: AbortSignal,
  publish: (message: StreamMessage) => void,
): Promise<void> {
  let failures = 0;
  let authRetries = 0;
  while (!signal.aborted) {
    const startedAt = Date.now();
    const outcome = await connectOnce(signal, publish);
    if (signal.aborted) return;
    if (Date.now() - startedAt >= STABLE_MS) {
      failures = 0;
      authRetries = 0;
    }

    switch (outcome) {
      // Fermé par le serveur (déconnexion, compte désactivé) ou droit refusé : on n'insiste pas.
      case 'closed':
      case 'forbidden':
        return;
      case 'expired':
      case 'unauthorized': {
        if (authRetries >= MAX_AUTH_RETRIES) return;
        authRetries += 1;
        // Le client API a peut-être déjà renouvelé le jeton de cet onglet ; sinon on le fait.
        if (!(await refreshSession())) {
          notifySessionExpired();
          return;
        }
        continue;
      }
      case 'replaced':
        await sleep(REPLACED_DELAY_MS, signal);
        continue;
      case 'rate_limited':
        await sleep(RATE_LIMITED_DELAY_MS, signal);
        continue;
      case 'dropped':
        await sleep(backoff(failures), signal);
        failures += 1;
        continue;
    }
  }
}

/**
 * Démarre la réception des notifications dans cet onglet : il écoute toujours les messages
 * relayés, et tient lui-même le flux s'il obtient le verrou. Renvoie la fonction d'arrêt.
 */
export function startNotificationStream(onMessage: (message: StreamMessage) => void): () => void {
  const controller = new AbortController();
  const { signal } = controller;
  const channel = 'BroadcastChannel' in window ? new BroadcastChannel(CHANNEL_NAME) : null;

  if (channel) {
    channel.onmessage = (event: MessageEvent<unknown>) => {
      const parsed = messageSchema.safeParse(event.data);
      if (parsed.success) onMessage(parsed.data);
    };
  }

  const publish = (message: StreamMessage) => {
    onMessage(message);
    channel?.postMessage(message);
  };

  const lead = async () => {
    await runStream(signal, publish);
    // Flux terminé sans reconnexion possible : on garde le verrou jusqu'à l'arrêt, pour qu'un
    // autre onglet ne rouvre pas aussitôt un flux voué au même sort.
    await untilAborted(signal);
  };

  if ('locks' in navigator) {
    // Attente du verrou annulée à l'arrêt (AbortError ignorée).
    navigator.locks.request(LOCK_NAME, { signal }, lead).catch(() => undefined);
  } else {
    // Navigateur sans verrous : chaque onglet tient son propre flux.
    void lead();
  }

  return () => {
    controller.abort();
    channel?.close();
  };
}
