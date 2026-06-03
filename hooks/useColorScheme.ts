import { useAppTheme } from '@/providers/AppThemeProvider';

export function useColorScheme() {
  return useAppTheme().scheme;
}
