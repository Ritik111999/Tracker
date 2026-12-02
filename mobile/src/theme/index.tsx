import React, {createContext, useContext, useEffect, useMemo, useState} from 'react';
import {Appearance, ColorSchemeName, useColorScheme} from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';

export type ThemeMode = 'system' | 'light' | 'dark';

export interface Palette {
  bg: string;
  surface: string;
  surfaceAlt: string;
  elevated: string;
  text: string;
  textSoft: string;
  muted: string;
  primary: string;
  primarySoft: string;
  primaryText: string;
  secondary: string;
  secondarySoft: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  border: string;
  overlay: string;
  tabBar: string;
  shadow: string;
}

export const lightPalette: Palette = {
  bg: '#FBF7F0',
  surface: '#FFFFFF',
  surfaceAlt: '#F4EEE4',
  elevated: '#FFFFFF',
  text: '#12262A',
  textSoft: '#334D4B',
  muted: '#6B7F7B',
  primary: '#0F766E',
  primarySoft: '#D9F2EC',
  primaryText: '#FFFFFF',
  secondary: '#F97316',
  secondarySoft: '#FEE9D7',
  success: '#059669',
  successSoft: '#D9F5E7',
  warning: '#D97706',
  warningSoft: '#FDF0D5',
  danger: '#DC2626',
  dangerSoft: '#FDE4E4',
  border: '#E8DFD1',
  overlay: 'rgba(8, 30, 30, 0.45)',
  tabBar: '#FFFDF8',
  shadow: 'rgba(18, 38, 42, 0.12)',
};

export const darkPalette: Palette = {
  bg: '#0B1717',
  surface: '#132523',
  surfaceAlt: '#1A302C',
  elevated: '#18302D',
  text: '#F6F2E9',
  textSoft: '#D7E4E0',
  muted: '#9BB2AD',
  primary: '#2DD4BF',
  primarySoft: '#14433E',
  primaryText: '#042F2B',
  secondary: '#FB923C',
  secondarySoft: '#47290F',
  success: '#34D399',
  successSoft: '#123B2D',
  warning: '#FBBF24',
  warningSoft: '#3F2E0B',
  danger: '#F87171',
  dangerSoft: '#421A1A',
  border: '#264440',
  overlay: 'rgba(0, 0, 0, 0.6)',
  tabBar: '#10211F',
  shadow: 'rgba(0, 0, 0, 0.4)',
};

export const radius = {
  sm: 10,
  md: 16,
  lg: 22,
  xl: 28,
  pill: 999,
};

export const spacing = (n: number) => n * 4;

export const fonts = {
  regular: 'sans-serif',
  medium: 'sans-serif-medium',
  bold: 'sans-serif',
};

interface ThemeContextValue {
  mode: ThemeMode;
  dark: boolean;
  colors: Palette;
  setMode: (mode: ThemeMode) => void;
}

const ThemeContext = createContext<ThemeContextValue | null>(null);
const THEME_KEY = 'goasplit.theme';

export function ThemeProvider({children}: {children: React.ReactNode}) {
  const system = useColorScheme();
  const [mode, setModeState] = useState<ThemeMode>('system');

  useEffect(() => {
    AsyncStorage.getItem(THEME_KEY).then(value => {
      if (value === 'light' || value === 'dark' || value === 'system') {
        setModeState(value);
      }
    });
  }, []);

  const setMode = (next: ThemeMode) => {
    setModeState(next);
    AsyncStorage.setItem(THEME_KEY, next).catch(() => undefined);
  };

  const resolved: ColorSchemeName = mode === 'system' ? system ?? 'light' : mode;
  const dark = resolved === 'dark';

  const value = useMemo(
    () => ({mode, dark, colors: dark ? darkPalette : lightPalette, setMode}),
    [mode, dark],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme(): ThemeContextValue {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error('useTheme must be used inside ThemeProvider');
  }
  return context;
}

export function useSystemAppearance(): ColorSchemeName | null {
  return Appearance.getColorScheme();
}

export const categoryColors = [
  '#F59E0B', '#6366F1', '#0EA5E9', '#8B5CF6', '#EC4899', '#22C55E',
  '#F97316', '#14B8A6', '#EF4444', '#EAB308', '#64748B', '#0F766E',
];
