"use client";

import React, { createContext, useContext, useEffect } from "react";

export type CyberLynxTheme = "light";

interface ThemeContextValue {
  theme: CyberLynxTheme;
  setTheme: (next: CyberLynxTheme) => void;
  toggleTheme: () => void;
}

const ThemeContext = createContext<ThemeContextValue>({
  theme: "light",
  setTheme: () => {},
  toggleTheme: () => {},
});

const STORAGE_KEY = "clx-theme";

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage failure
    }
  }, []);

  return (
    <ThemeContext.Provider
      value={{
        theme: "light",
        setTheme: () => {
          document.documentElement.dataset.theme = "light";
        },
        toggleTheme: () => {
          document.documentElement.dataset.theme = "light";
        },
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
