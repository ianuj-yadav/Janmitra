"use client";

import { create } from "zustand";
import { persist, createJSONStorage } from "zustand/middleware";

interface UiState {
  language: string;
  sidebarOpen: boolean; // mobile drawer
  sidebarCollapsed: boolean; // desktop
  setLanguage: (lang: string) => void;
  setSidebarOpen: (open: boolean) => void;
  toggleSidebar: () => void;
  toggleCollapsed: () => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      language: "en",
      sidebarOpen: false,
      sidebarCollapsed: false,
      setLanguage: (language) => set({ language }),
      setSidebarOpen: (sidebarOpen) => set({ sidebarOpen }),
      toggleSidebar: () => set((s) => ({ sidebarOpen: !s.sidebarOpen })),
      toggleCollapsed: () => set((s) => ({ sidebarCollapsed: !s.sidebarCollapsed })),
    }),
    {
      name: "janmitra-ui",
      skipHydration: true,
      storage: createJSONStorage(() => localStorage),
      partialize: (state) => ({ language: state.language }),
    }
  )
);
