import { create } from 'zustand';
import { can, type Permission } from '@/api/permissions';
import type { components } from '@/api/schema';

export type Profile = components['schemas']['Profile'];
export type SessionStatus = 'booting' | 'authenticated' | 'anonymous';
export type EndedReason = 'expired' | 'signed_out' | null;

interface AuthState {
  status: SessionStatus;
  /** En mémoire uniquement. */
  accessToken: string | null;
  sessionId: string | null;
  profile: Profile | null;
  endedReason: EndedReason;
  setTokens: (accessToken: string, sessionId: string | null) => void;
  setProfile: (profile: Profile) => void;
  reset: (reason?: EndedReason) => void;
}

export const useAuthStore = create<AuthState>()((set) => ({
  status: 'booting',
  accessToken: null,
  sessionId: null,
  profile: null,
  endedReason: null,
  setTokens: (accessToken, sessionId) => set({ accessToken, sessionId }),
  setProfile: (profile) => set({ profile, status: 'authenticated', endedReason: null }),
  reset: (reason = null) =>
    set({
      status: 'anonymous',
      accessToken: null,
      sessionId: null,
      profile: null,
      endedReason: reason,
    }),
}));

export const isAuthenticated = (): boolean => useAuthStore.getState().status === 'authenticated';

/** Droit de la personne connectée sur une opération du contrat (R17), hors composant (gardes de route). */
export const canCurrentUser = (operation: Permission): boolean => {
  const profile = useAuthStore.getState().profile;
  return can(profile?.role, operation, profile?.is_platform_admin === true);
};

/** Même chose dans un composant : se met à jour si le profil change. */
export function useCan(operation: Permission): boolean {
  return useAuthStore((s) =>
    can(s.profile?.role, operation, s.profile?.is_platform_admin === true),
  );
}
