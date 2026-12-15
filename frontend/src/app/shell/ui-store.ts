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
  toggleSidebar: () => void;
  setMobileNavOpen: (open: boolean) => void;
  setPaletteOpen: (open: boolean) => void;
  setShortcutsHelpOpen: (open: boolean) => void;
}

export const useShellUi = create<ShellUiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      paletteOpen: false,
      shortcutsHelpOpen: false,
      toggleSidebar: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setPaletteOpen: (paletteOpen) => set({ paletteOpen, shortcutsHelpOpen: false }),
      setShortcutsHelpOpen: (shortcutsHelpOpen) => set({ shortcutsHelpOpen, paletteOpen: false }),
    }),
    {
      name: 'tupleo-shell',
      partialize: (s) => ({ sidebarCollapsed: s.sidebarCollapsed }),
    },
  ),
);
