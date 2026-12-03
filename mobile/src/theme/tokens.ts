import type { TextStyle, ViewStyle } from 'react-native';

export interface Palette {
  background: string;
  surface: string;
  surfaceMuted: string;
  surfaceRaised: string;
  border: string;
  borderStrong: string;
  text: string;
  textMuted: string;
  textSubtle: string;
  primary: string;
  primaryPressed: string;
  primarySoft: string;
  onPrimary: string;
  secondary: string;
  secondarySoft: string;
  onSecondary: string;
  success: string;
  successSoft: string;
  warning: string;
  warningSoft: string;
  danger: string;
  dangerSoft: string;
  info: string;
  infoSoft: string;
  overlay: string;
  inputBackground: string;
  tabBar: string;
  skeleton: string;
}

export const lightPalette: Palette = {
  background: '#FBF7F0',
  surface: '#FFFFFF',
  surfaceMuted: '#F3EEE5',
  surfaceRaised: '#FFFFFF',
  border: '#E9E1D4',
  borderStrong: '#D8CEBD',
  text: '#152522',
  textMuted: '#5C6B66',
  textSubtle: '#8B9793',
  primary: '#0F766E',
  primaryPressed: '#0B5E58',
  primarySoft: '#D9EFEC',
  onPrimary: '#FFFFFF',
  secondary: '#F97316',
  secondarySoft: '#FFE6D5',
  onSecondary: '#FFFFFF',
  success: '#15803D',
  successSoft: '#DCFCE7',
  warning: '#B45309',
  warningSoft: '#FEF3C7',
  danger: '#B91C1C',
  dangerSoft: '#FEE2E2',
  info: '#1D4ED8',
  infoSoft: '#DBEAFE',
  overlay: 'rgba(10, 25, 22, 0.45)',
  inputBackground: '#FFFDF9',
  tabBar: '#FFFFFF',
  skeleton: '#EFE8DC',
};

export const darkPalette: Palette = {
  background: '#0B1615',
  surface: '#12201E',
  surfaceMuted: '#182A27',
  surfaceRaised: '#1B302C',
  border: '#243B36',
  borderStrong: '#31504A',
  text: '#F2F7F4',
  textMuted: '#A9BAB4',
  textSubtle: '#7A8F89',
  primary: '#2DD4BF',
  primaryPressed: '#22B8A5',
  primarySoft: '#123A34',
  onPrimary: '#062A25',
  secondary: '#FB923C',
  secondarySoft: '#3A2414',
  onSecondary: '#2A1607',
  success: '#4ADE80',
  successSoft: '#123322',
  warning: '#FBBF24',
  warningSoft: '#3A2E10',
  danger: '#F87171',
  dangerSoft: '#3A1717',
  info: '#60A5FA',
  infoSoft: '#12233F',
  overlay: 'rgba(0, 0, 0, 0.6)',
  inputBackground: '#0F1D1B',
  tabBar: '#0F1D1B',
  skeleton: '#1D302C',
};

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 20,
  xxl: 24,
  huge: 32,
  giant: 40,
} as const;

export const radii = {
  xs: 6,
  sm: 10,
  md: 14,
  lg: 20,
  xl: 28,
  pill: 999,
} as const;

export const typography = {
  display: {
    fontSize: 34,
    lineHeight: 40,
    fontWeight: '700',
    letterSpacing: -0.6,
  },
  title: {
    fontSize: 26,
    lineHeight: 32,
    fontWeight: '700',
    letterSpacing: -0.3,
  },
  heading: {
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
  },
  subheading: {
    fontSize: 17,
    lineHeight: 23,
    fontWeight: '600',
  },
  body: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '400',
  },
  bodyStrong: {
    fontSize: 15,
    lineHeight: 22,
    fontWeight: '600',
  },
  small: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '400',
  },
  smallStrong: {
    fontSize: 13,
    lineHeight: 18,
    fontWeight: '600',
  },
  caption: {
    fontSize: 11,
    lineHeight: 15,
    fontWeight: '600',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  button: {
    fontSize: 15,
    lineHeight: 20,
    fontWeight: '600',
  },
} satisfies Record<string, TextStyle>;

export function createShadows(isDark: boolean): {
  card: ViewStyle;
  floating: ViewStyle;
} {
  return {
    card: isDark
      ? {
          shadowColor: '#000000',
          shadowOpacity: 0.35,
          shadowRadius: 14,
          shadowOffset: { width: 0, height: 6 },
          elevation: 3,
        }
      : {
          shadowColor: '#5C4B2E',
          shadowOpacity: 0.08,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 3,
        },
    floating: isDark
      ? {
          shadowColor: '#000000',
          shadowOpacity: 0.5,
          shadowRadius: 20,
          shadowOffset: { width: 0, height: 10 },
          elevation: 8,
        }
      : {
          shadowColor: '#3F3320',
          shadowOpacity: 0.16,
          shadowRadius: 24,
          shadowOffset: { width: 0, height: 12 },
          elevation: 8,
        },
  };
}
