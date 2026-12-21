import { create } from "zustand";

interface ShellState {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  /** Phone "More" menu sheet, opened from the bottom tab bar or the Home ☰ button. */
  menuOpen: boolean;
  setMenuOpen: (open: boolean) => void;
}

export const useShellStore = create<ShellState>((set) => ({
  sidebarOpen: true,
  setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
  menuOpen: false,
  setMenuOpen: (menuOpen) => set({ menuOpen }),
}));
