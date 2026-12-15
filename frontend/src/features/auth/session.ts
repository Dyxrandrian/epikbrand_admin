import { configureAuth, refreshSession } from '@/api/auth-bridge';
import { authApi, type LoginInput, type Tokens } from './auth-api';
import { useAuthStore } from './auth-store';

const LOCK_NAME = 'tupleo-refresh';
const CHANNEL_NAME = 'tupleo-auth';

const store = useAuthStore;
let channel: BroadcastChannel | null = null;

/**
 * Un seul rafraîchissement à la fois, même entre onglets (R11) : ils partagent le même cookie,
 * et deux rotations simultanées du même jeton seraient vues comme un rejeu par le backend.
 */
function withRefreshLock<T>(task: () => Promise<T>): Promise<T> {
  return 'locks' in navigator ? navigator.locks.request(LOCK_NAME, task) : task();
}

/** Seul le jeton d'accès est gardé, en mémoire (R10). Le jeton de rafraîchissement est dans un cookie httpOnly. */
function applyTokens(tokens: Tokens): void {
  store.getState().setTokens(tokens.access_token, tokens.session_id);
}

async function refreshTokens(): Promise<boolean> {
  return withRefreshLock(async () => {
    try {
      applyTokens(await authApi.refresh());
      return true;
    } catch {
      // Cookie absent, expiré ou rejoué (le serveur l'efface), ou panne : la session ne peut pas être prolongée.
      return false;
    }
  });
}

async function loadProfile(): Promise<void> {
  store.getState().setProfile(await authApi.me());
}

/** Relit le profil de la personne connectée (après un changement d'avatar, par exemple). */
export const reloadProfile = loadProfile;

let booting: Promise<void> | null = null;

/**
 * Appelé une fois au démarrage. Le cookie est illisible en JavaScript : on tente toujours un
 * rafraîchissement, un 401 signifie simplement « pas de session ».
 */
export function bootstrapSession(): Promise<void> {
  booting ??= (async () => {
    try {
      if (!(await refreshSession())) return store.getState().reset();
      await loadProfile();
    } catch {
      store.getState().reset();
    }
  })();
  return booting;
}

export async function signIn(credentials: LoginInput): Promise<void> {
  applyTokens(await authApi.login(credentials));
  try {
    await loadProfile();
  } catch (error) {
    store.getState().reset();
    throw error;
  }
}

export async function signOut(options: { everywhere?: boolean } = {}): Promise<void> {
  try {
    if (options.everywhere) await authApi.logoutAll();
    else await authApi.logout();
  } catch {
    /* la déconnexion locale doit toujours aboutir, même si le serveur ne répond pas */
  }
  endSession('signed_out');
  channel?.postMessage('logout');
}

function endSession(reason: 'expired' | 'signed_out'): void {
  store.getState().reset(reason);
}

/** Branche la session sur le client API et prévient les autres onglets (R12). */
export function initSession(): void {
  // Ancienne version : le jeton de rafraîchissement était dans localStorage. On efface ce reste.
  try {
    localStorage.removeItem('tupleo-rt');
  } catch {
    /* stockage indisponible : rien à effacer */
  }
  configureAuth({
    getAccessToken: () => store.getState().accessToken,
    refresh: refreshTokens,
    onSessionExpired: () => {
      if (store.getState().status === 'authenticated') store.getState().reset('expired');
    },
  });
  if ('BroadcastChannel' in window) {
    channel = new BroadcastChannel(CHANNEL_NAME);
    channel.onmessage = (event: MessageEvent<unknown>) => {
      if (event.data === 'logout' && store.getState().status === 'authenticated')
        endSession('signed_out');
    };
  }
}
