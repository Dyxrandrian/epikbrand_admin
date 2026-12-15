import { useMutation } from '@tanstack/react-query';
import { api } from '@/api/client';
import type { components } from '@/api/schema';
import { unwrap } from '@/api/unwrap';
import { useAuthStore } from '@/features/auth';

export type UpdateProfileInput = components['schemas']['UpdateProfileDto'];

/** PATCH /me : le profil renvoyé remplace celui de la session (menu, en-tête…). */
export function useUpdateProfile() {
  return useMutation({
    mutationFn: async (body: UpdateProfileInput) => unwrap(await api.PATCH('/me', { body })),
    onSuccess: (profile) => useAuthStore.getState().setProfile(profile),
  });
}
