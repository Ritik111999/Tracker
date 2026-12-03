import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useColorScheme } from 'react-native';

import type { ThemeMode } from '../api/types';
import { STORAGE_KEYS } from '../storage/keys';
import { readString, writeString } from '../storage/cache';
import {
  createShadows,
  darkPalette,
  lightPalette,
  radii,
  spacing,
  typography,
  type Palette,
} from './tokens';

export interface Theme {
  mode: ThemeMode;
  scheme: 'light' | 'dark';
  isDark: boolean;
  colors: Palette;
  spacing: typeof spacing;
  radii: typeof radii;
  typography: typeof typography;
  shadows: ReturnType<typeof createShadows>;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<Theme | null>(null);

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const systemScheme = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    let active = true;

    readString(STORAGE_KEYS.themeMode)
      .then(value => {
        if (
          active &&
          (value === 'system' || value === 'light' || value === 'dark')
        ) {
          setModeState(value);
        }
      })
      .catch(() => undefined);

    return () => {
      active = false;
    };
  }, []);

  const setMode = useCallback((next: ThemeMode) => {
    setModeState(next);
    writeString(STORAGE_KEYS.themeMode, next).catch(() => undefined);
  }, []);

  const scheme: 'light' | 'dark' =
    mode === 'system' ? (systemScheme === 'dark' ? 'dark' : 'light') : mode;
  const isDark = scheme === 'dark';

  const value = useMemo<Theme>(
    () => ({
      mode,
      scheme,
      isDark,
      colors: isDark ? darkPalette : lightPalette,
      spacing,
      radii,
      typography,
      shadows: createShadows(isDark),
      setMode,
    }),
    [isDark, mode, scheme, setMode],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): Theme {
  const theme = useContext(ThemeContext);

  if (!theme) {
    throw new Error('useTheme must be used within a ThemeProvider');
  }

  return theme;
}
