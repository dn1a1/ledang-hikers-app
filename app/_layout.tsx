import { Stack } from 'expo-router';

import { AppThemeProvider } from '@/providers/AppThemeProvider';

export default function RootLayout() {
  return (
    <AppThemeProvider>
      <Stack screenOptions={{ headerShown: false, animation: 'fade' }} />
    </AppThemeProvider>
  );
}
