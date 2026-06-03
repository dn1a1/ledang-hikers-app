import AsyncStorage from '@react-native-async-storage/async-storage';
import { ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { StatusBar } from 'expo-status-bar';
import {
  createContext,
  useContext,
  useEffect,
  useMemo,
  useState,
  type PropsWithChildren,
} from 'react';
import { useColorScheme as useSystemColorScheme } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import {
  navigationThemes,
  themes,
  type AppTheme,
  type ThemePreference,
  type ThemeScheme,
} from '@/constants/theme';

const STORAGE_KEY = 'app-theme-preference';

type AppThemeContextValue = {
  preference: ThemePreference;
  scheme: ThemeScheme;
  theme: AppTheme;
  setPreference: (preference: ThemePreference) => Promise<void>;
  toggleTheme: () => Promise<void>;
};

const AppThemeContext = createContext<AppThemeContextValue | null>(null);

function resolveScheme(
  preference: ThemePreference,
  systemScheme: ReturnType<typeof useSystemColorScheme>
): ThemeScheme {
  if (preference === 'system') {
    return systemScheme === 'dark' ? 'dark' : 'light';
  }

  return preference;
}

export function AppThemeProvider({ children }: PropsWithChildren) {
  const systemScheme = useSystemColorScheme();
  const [preference, setPreferenceState] = useState<ThemePreference>('system');

  useEffect(() => {
    const loadPreference = async () => {
      const stored = await AsyncStorage.getItem(STORAGE_KEY);

      if (stored === 'light' || stored === 'dark' || stored === 'system') {
        setPreferenceState(stored);
      }
    };

    loadPreference().catch((error) => {
      console.warn('Failed to load theme preference', error);
    });
  }, []);

  const scheme = resolveScheme(preference, systemScheme);
  const theme = themes[scheme];

  const setPreference = async (nextPreference: ThemePreference) => {
    setPreferenceState(nextPreference);
    await AsyncStorage.setItem(STORAGE_KEY, nextPreference);
  };

  const toggleTheme = async () => {
    const nextPreference = scheme === 'dark' ? 'light' : 'dark';
    await setPreference(nextPreference);
  };

  const value = useMemo(
    () => ({
      preference,
      scheme,
      theme,
      setPreference,
      toggleTheme,
    }),
    [preference, scheme, theme]
  );

  return (
    <AppThemeContext.Provider value={value}>
      <SafeAreaProvider>
        <NavigationThemeProvider value={navigationThemes[scheme]}>
          <StatusBar
            style={scheme === 'dark' ? 'light' : 'dark'}
            backgroundColor={theme.colors.background}
            translucent={false}
          />
          {children}
        </NavigationThemeProvider>
      </SafeAreaProvider>
    </AppThemeContext.Provider>
  );
}

export function useAppTheme() {
  const context = useContext(AppThemeContext);

  if (!context) {
    throw new Error('useAppTheme must be used within AppThemeProvider');
  }

  return context;
}
