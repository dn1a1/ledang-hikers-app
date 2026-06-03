import { DarkTheme, DefaultTheme, type Theme as NavigationTheme } from '@react-navigation/native';

export type ThemePreference = 'system' | 'light' | 'dark';
export type ThemeScheme = 'light' | 'dark';

export type ThemeColors = {
  background: string;
  foreground: string;
  card: string;
  cardForeground: string;
  popover: string;
  popoverForeground: string;
  primary: string;
  primaryForeground: string;
  secondary: string;
  secondaryForeground: string;
  muted: string;
  mutedForeground: string;
  accent: string;
  accentForeground: string;
  destructive: string;
  destructiveForeground: string;
  border: string;
  input: string;
  ring: string;
  chart1: string;
  chart2: string;
  chart3: string;
  chart4: string;
  chart5: string;
  sidebar: string;
  sidebarForeground: string;
  sidebarPrimary: string;
  sidebarPrimaryForeground: string;
  sidebarAccent: string;
  sidebarAccentForeground: string;
  sidebarBorder: string;
  sidebarRing: string;
  text: string;
  tint: string;
  icon: string;
  tabIconDefault: string;
  tabIconSelected: string;
};

export type AppTheme = {
  scheme: ThemeScheme;
  colors: ThemeColors;
  radius: {
    sm: number;
    md: number;
    lg: number;
    xl: number;
  };
  spacing: number;
  fonts: {
    sans: string;
    serif: string;
    mono: string;
  };
  shadows: {
    xs: string;
    sm: string;
    md: string;
    lg: string;
    xl: string;
    '2xl': string;
  };
};

const sharedTheme = {
  radius: {
    sm: 4,
    md: 6,
    lg: 8,
    xl: 12,
  },
  spacing: 4,
  fonts: {
    sans: 'System',
    serif: 'Georgia',
    mono: 'monospace',
  },
  shadows: {
    xs: '0px 1px 2px rgba(0, 0, 0, 0.09)',
    sm: '0px 1px 2px rgba(0, 0, 0, 0.18)',
    md: '0px 2px 4px rgba(0, 0, 0, 0.18)',
    lg: '0px 4px 6px rgba(0, 0, 0, 0.18)',
    xl: '0px 8px 10px rgba(0, 0, 0, 0.18)',
    '2xl': '0px 1px 2px rgba(0, 0, 0, 0.45)',
  },
} as const;

export const lightColors: ThemeColors = {
  background: '#F5F7FF',
  foreground: '#12121A',
  card: '#FCFCFF',
  cardForeground: '#12121A',
  popover: '#F5F7FF',
  popoverForeground: '#12121A',
  primary: '#12121A',
  primaryForeground: '#F5F7FF',
  secondary: '#F0F0F0',
  secondaryForeground: '#12121A',
  muted: '#F7F7F7',
  mutedForeground: '#6C6C75',
  accent: '#F0F0F0',
  accentForeground: '#12121A',
  destructive: '#D85A6B',
  destructiveForeground: '#F5F7FF',
  border: '#EBEBED',
  input: '#F0F0F0',
  ring: '#12121A',
  chart1: '#D8AB42',
  chart2: '#5E56D8',
  chart3: '#B8B8B8',
  chart4: '#ECECEC',
  chart5: '#72727A',
  sidebar: '#F5F7FF',
  sidebarForeground: '#12121A',
  sidebarPrimary: '#12121A',
  sidebarPrimaryForeground: '#F5F7FF',
  sidebarAccent: '#F0F0F0',
  sidebarAccentForeground: '#12121A',
  sidebarBorder: '#F0F0F0',
  sidebarRing: '#12121A',
  text: '#12121A',
  tint: '#12121A',
  icon: '#7B7B87',
  tabIconDefault: '#7B7B87',
  tabIconSelected: '#12121A',
};

export const darkColors: ThemeColors = {
  background: '#0B0B11',
  foreground: '#DCE2F7',
  card: '#202028',
  cardForeground: '#DCE2F7',
  popover: '#2A2A33',
  popoverForeground: '#DCE2F7',
  primary: '#DCE2F7',
  primaryForeground: '#0B0B11',
  secondary: '#404047',
  secondaryForeground: '#DCE2F7',
  muted: '#3A3A40',
  mutedForeground: '#B8B8C0',
  accent: '#505058',
  accentForeground: '#DCE2F7',
  destructive: '#F16377',
  destructiveForeground: '#0B0B11',
  border: '#42424A',
  input: '#505058',
  ring: '#B8B8C0',
  chart1: '#D8AB42',
  chart2: '#6E67E0',
  chart3: '#8F8F96',
  chart4: '#707078',
  chart5: '#ECECEC',
  sidebar: '#2A2A33',
  sidebarForeground: '#DCE2F7',
  sidebarPrimary: '#DCE2F7',
  sidebarPrimaryForeground: '#0B0B11',
  sidebarAccent: '#505058',
  sidebarAccentForeground: '#DCE2F7',
  sidebarBorder: '#505058',
  sidebarRing: '#B8B8C0',
  text: '#DCE2F7',
  tint: '#DCE2F7',
  icon: '#A7A7B2',
  tabIconDefault: '#A7A7B2',
  tabIconSelected: '#DCE2F7',
};

export const themes: Record<ThemeScheme, AppTheme> = {
  light: {
    scheme: 'light',
    colors: lightColors,
    ...sharedTheme,
  },
  dark: {
    scheme: 'dark',
    colors: darkColors,
    ...sharedTheme,
  },
};

export const navigationThemes: Record<ThemeScheme, NavigationTheme> = {
  light: {
    ...DefaultTheme,
    colors: {
      ...DefaultTheme.colors,
      primary: lightColors.primary,
      background: lightColors.background,
      card: lightColors.card,
      text: lightColors.foreground,
      border: lightColors.border,
      notification: lightColors.destructive,
    },
  },
  dark: {
    ...DarkTheme,
    colors: {
      ...DarkTheme.colors,
      primary: darkColors.primary,
      background: darkColors.background,
      card: darkColors.card,
      text: darkColors.foreground,
      border: darkColors.border,
      notification: darkColors.destructive,
    },
  },
};
