import { create } from 'zustand';
import { persist } from 'zustand/middleware';

/** État d'interface de la coque uniquement : aucune donnée serveur ici (R19). */
interface ShellUiState {
  /** Barre latérale réduite aux icônes (ordinateur), mémorisée entre les visites. */
  sidebarCollapsed: boolean;
  /** Menu de navigation ouvert (téléphone et tablette). */
  mobileNavOpen: boolean;
  paletteOpen: boolean;
  shortcutsHelpOpen: boolean;
  quickActionsOpen: boolean;
  /** Création lancée depuis une action rapide (fenêtre ouverte par la coque). */
  quickCreate: QuickCreate | null;
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  setShortcutsHelpOpen: (open: boolean) => void;
  setQuickActionsOpen: (open: boolean) => void;
  setQuickCreate: (request: QuickCreate | null) => void;
}

export interface QuickCreate {
  key: string;
  /** Valeurs imposées ou déduites du contexte par le serveur (client_id, project_id…). */
  values: Record<string, unknown>;
}

export const useShellUi = create<ShellUiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      paletteOpen: false,
      shortcutsHelpOpen: false,
      quickActionsOpen: false,
      quickCreate: null,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setPaletteOpen: (paletteOpen) =>
        set({ paletteOpen, shortcutsHelpOpen: false, quickActionsOpen: false }),
      setShortcutsHelpOpen: (shortcutsHelpOpen) =>
        set({ shortcutsHelpOpen, paletteOpen: false, quickActionsOpen: false }),
      setQuickActionsOpen: (quickActionsOpen) =>
        set({ quickActionsOpen, paletteOpen: false, shortcutsHelpOpen: false }),
      setQuickCreate: (quickCreate) =>
        set({ quickCreate, paletteOpen: false, quickActionsOpen: false }),
    }),
    {
      name: 'tupleo-shell',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);
