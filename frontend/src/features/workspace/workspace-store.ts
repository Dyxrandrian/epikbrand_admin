import { create } from 'zustand';
import { api } from '@/api/client';
import { isApiError } from '@/api/api-error';
import type { components } from '@/api/schema';
import { unwrap } from '@/api/unwrap';
import { currentWorkspace } from '@/config/workspace';

export type WorkspaceBranding = components['schemas']['WorkspaceBranding'];

type State =
  | { status: 'main' } // domaine principal : marque Tupleo
  | { status: 'loading' }
  | { status: 'ready'; branding: WorkspaceBranding }
  | { status: 'not_found' }
  | { status: 'error' };

export const useWorkspaceStore = create<State>(() =>
  currentWorkspace ? { status: 'loading' } : { status: 'main' },
);

/** Lit l'habillage public de l'espace ouvert (une fois au démarrage, et après une modification). */
export async function loadWorkspace(): Promise<void> {
  if (!currentWorkspace) return;
  try {
    const branding = unwrap(
      await api.GET('/workspaces/{slug}', { params: { path: { slug: currentWorkspace } } }),
    );
    useWorkspaceStore.setState({ status: 'ready', branding });
  } catch (error) {
    useWorkspaceStore.setState(
      isApiError(error) && error.status === 404 ? { status: 'not_found' } : { status: 'error' },
    );
  }
}

/** Habillage de l'espace ouvert, ou null (domaine principal, ou pas encore chargé). */
export function useBranding(): WorkspaceBranding | null {
  return useWorkspaceStore((s) => (s.status === 'ready' ? s.branding : null));
}
