"use client";

import React, { createContext, useContext, useEffect, useState } from "react";

export type CyberLynxTheme = "light" | "dark";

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
  const [theme, setThemeState] = useState<CyberLynxTheme>("light");

  useEffect(() => {
    let active = true;
    const saved = window.localStorage.getItem(STORAGE_KEY);
    const resolved: CyberLynxTheme = saved === "dark" ? "dark" : "light";
    document.documentElement.dataset.theme = resolved;
    Promise.resolve().then(() => {
      if (active) setThemeState(resolved);
    });
    return () => {
      active = false;
    };
  }, []);

  const setTheme = (next: CyberLynxTheme) => {
    setThemeState(next);
    document.documentElement.dataset.theme = next;
    try {
      window.localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage failure
    }
  };

  const toggleTheme = () => {
    setTheme(theme === "light" ? "dark" : "light");
  };

  return (
    <ThemeContext.Provider value={{ theme, setTheme, toggleTheme }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
