import { create } from "zustand";

interface ThemeState {
  theme: "dark" | "light";
  toggle: () => void;
  setTheme: (t: "dark" | "light") => void;
}

export const useThemeStore = create<ThemeState>((set) => ({
  theme: (typeof window !== "undefined" && localStorage.getItem("erp-theme") as "dark" | "light") || "dark",
  toggle: () =>
    set((state) => {
      const next = state.theme === "dark" ? "light" : "dark";
      if (typeof window !== "undefined") localStorage.setItem("erp-theme", next);
      document.documentElement.setAttribute("data-theme", next);
      return { theme: next };
    }),
  setTheme: (t) => {
    if (typeof window !== "undefined") localStorage.setItem("erp-theme", t);
    document.documentElement.setAttribute("data-theme", t);
    set({ theme: t });
  },
}));
