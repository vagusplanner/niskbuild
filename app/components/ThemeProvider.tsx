"use client";

import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { usePathname } from 'next/navigation';
import {
  APPEARANCE_STORAGE_KEY,
  THEME_STORAGE_KEY,
  appearanceForPath,
  type ThemePreference,
} from '@/lib/theme';
import { safeLocalStorageSet } from '@/lib/safe-storage';

type ThemeContextValue = {
  preference: ThemePreference;
  resolved: 'light';
  setPreference: (pref: ThemePreference) => void;
};

const ThemeContext = createContext<ThemeContextValue | null>(null);

function applyLightTheme() {
  document.documentElement.setAttribute('data-theme', 'light');
  document.documentElement.style.colorScheme = 'light';
}

/** Brand uses forged iron & melted copper palette — single theme across the app. */
export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const [preference, setPreferenceState] = useState<ThemePreference>('light');
  const pathname = usePathname();

  // Off-white by default on app pages (not the builder, not public dark pages).
  useEffect(() => {
    let stored: string | null = null;
    try {
      stored = localStorage.getItem(APPEARANCE_STORAGE_KEY);
    } catch {
      /* storage blocked */
    }
    const next = appearanceForPath(pathname || '/', stored);
    if (next) document.documentElement.setAttribute('data-appearance', next);
    else document.documentElement.removeAttribute('data-appearance');
  }, [pathname]);

  useEffect(() => {
    applyLightTheme();
    // Must never throw — Firefox ETP / sandboxed iframes forbid localStorage.
    safeLocalStorageSet(THEME_STORAGE_KEY, 'light');
    setPreferenceState('light');
  }, []);

  const setPreference = useCallback((_pref: ThemePreference) => {
    safeLocalStorageSet(THEME_STORAGE_KEY, 'light');
    setPreferenceState('light');
    applyLightTheme();
  }, []);

  return (
    <ThemeContext.Provider value={{ preference, resolved: 'light', setPreference }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    return {
      preference: 'light' as ThemePreference,
      resolved: 'light' as const,
      setPreference: () => {},
    };
  }
  return ctx;
}
