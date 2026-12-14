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

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  return Boolean(target.closest("input, textarea, select, [contenteditable='true']"));
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  useEffect(() => {
    document.documentElement.dataset.theme = "light";
    try {
      window.localStorage.removeItem(STORAGE_KEY);
    } catch {
      // ignore storage failure
    }

    const blockNonEditable = (e: Event) => {
      if (!isEditableTarget(e.target)) {
        e.preventDefault();
      }
    };

    const blockCopyKeys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && ["c", "x", "a", "u"].includes(e.key.toLowerCase())) {
        if (!isEditableTarget(document.activeElement) && !isEditableTarget(e.target)) {
          e.preventDefault();
        }
      }
    };

    document.addEventListener("selectstart", blockNonEditable);
    document.addEventListener("copy", blockNonEditable);
    document.addEventListener("cut", blockNonEditable);
    document.addEventListener("contextmenu", blockNonEditable);
    document.addEventListener("dragstart", blockNonEditable);
    document.addEventListener("keydown", blockCopyKeys);

    return () => {
      document.removeEventListener("selectstart", blockNonEditable);
      document.removeEventListener("copy", blockNonEditable);
      document.removeEventListener("cut", blockNonEditable);
      document.removeEventListener("contextmenu", blockNonEditable);
      document.removeEventListener("dragstart", blockNonEditable);
      document.removeEventListener("keydown", blockCopyKeys);
    };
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
