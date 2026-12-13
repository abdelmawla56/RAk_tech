import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { RAKTECH_BRAND_THEME, type ColorMode } from '@raktech/shared';
import { useAuth } from './AuthContext';

const COLOR_MODE_KEY = 'raktech_color_mode';

interface ThemeContextValue {
  colorMode: ColorMode;
  toggleColorMode: () => void;
  setColorMode: (mode: ColorMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const { user, club } = useAuth();
  const [colorMode, setColorModeState] = useState<ColorMode>(() => {
    if (typeof window === 'undefined') return 'light';
    const saved = window.localStorage.getItem(COLOR_MODE_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  });

  // Apply light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (colorMode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    window.localStorage.setItem(COLOR_MODE_KEY, colorMode);
  }, [colorMode]);

  // Apply per-club accent CSS variables (Admin screens ALWAYS use RakTech brand colors)
  useEffect(() => {
    const root = document.documentElement;
    const isClubUser = user && user.role !== 'ADMIN' && club;

    if (isClubUser) {
      root.style.setProperty('--color-accent', club.config.theme.accentColor);
      root.style.setProperty('--color-accent-hover', club.config.theme.accentHoverColor);
      root.style.setProperty('--color-accent-foreground', club.config.theme.accentForeground);
    } else {
      root.style.setProperty('--color-accent', RAKTECH_BRAND_THEME.accentColor);
      root.style.setProperty('--color-accent-hover', RAKTECH_BRAND_THEME.accentHoverColor);
      root.style.setProperty('--color-accent-foreground', RAKTECH_BRAND_THEME.accentForeground);
    }
  }, [user, club]);

  const setColorMode = useCallback((mode: ColorMode) => {
    setColorModeState(mode);
  }, []);

  const toggleColorMode = useCallback(() => {
    setColorModeState((prev) => (prev === 'dark' ? 'light' : 'dark'));
  }, []);

  return (
    <ThemeContext.Provider value={{ colorMode, toggleColorMode, setColorMode }}>
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider');
  return ctx;
}
