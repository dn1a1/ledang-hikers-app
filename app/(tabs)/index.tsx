import { useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import {
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

export default function MainPage() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { scheme, theme } = useAppTheme();
  const isWide = width >= 820;
  const isDark = scheme === 'dark';
  const colors = theme.colors;

  return (
    <SafeAreaView
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <StatusBar
        style={isDark ? 'light' : 'dark'}
        backgroundColor={colors.background}
      />
      <ScrollView
        contentContainerStyle={[
          styles.scrollContent,
          isWide && styles.scrollContentWide,
        ]}
      >
        <View style={styles.hero}>
          <Text style={[styles.eyebrow, { color: colors.chart2 }]}>
            Gunung Ledang National Park
          </Text>
          <Text style={[styles.appTitle, { color: colors.foreground }]}>
            TrailGuard
          </Text>
          <Text style={[styles.appSubtitle, { color: colors.mutedForeground }]}>
            Check in hikers, manage guider sessions, and keep the declaration
            flow usable on every screen size.
          </Text>
        </View>

        <View style={[styles.actions, isWide && styles.actionsWide]}>
          <Pressable
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
              isWide && styles.cardWide,
              pressed && styles.cardPressed,
            ]}
            onPress={() => router.push('/daftar')}
          >
            <Text style={[styles.cardKicker, { color: colors.chart2 }]}>
              Hiker Flow
            </Text>
            <Text style={[styles.cardTitle, { color: colors.cardForeground }]}>
              Digital Item Declaration
            </Text>
            <Text
              style={[styles.cardDescription, { color: colors.mutedForeground }]}
            >
              Start check-in, scan the active QR session, and complete the entry
              declaration with a mobile-friendly form.
            </Text>
            <Text style={[styles.cardAction, { color: colors.primary }]}>
              Open declaration
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.card,
              {
                backgroundColor: colors.sidebar,
                borderColor: colors.sidebarBorder,
              },
              isWide && styles.cardWide,
              pressed && styles.cardPressed,
            ]}
            onPress={() => router.push('/login-guider')}
          >
            <Text style={[styles.cardKicker, { color: colors.chart1 }]}>
              Guider Flow
            </Text>
            <Text style={[styles.cardTitle, { color: colors.sidebarForeground }]}>
              Guider Dashboard Login
            </Text>
            <Text
              style={[styles.cardDescription, { color: colors.mutedForeground }]}
            >
              Sign in as a guider, monitor active hikers, and present the live
              QR session without cramped spacing.
            </Text>
            <Text style={[styles.cardAction, { color: colors.primary }]}>
              Go to guider login
            </Text>
          </Pressable>
        </View>

        <View style={styles.footer}>
          <Text style={[styles.footerText, { color: colors.mutedForeground }]}>
            Gunung Ledang National Park © 2026
          </Text>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'space-between',
    paddingHorizontal: 20,
    paddingTop: 24,
    paddingBottom: 28,
    gap: 28,
  },
  scrollContentWide: {
    paddingHorizontal: 32,
    paddingTop: 40,
  },
  hero: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    gap: 10,
  },
  eyebrow: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.4,
    textTransform: 'uppercase',
  },
  appTitle: {
    fontSize: 42,
    fontWeight: '900',
    letterSpacing: -1.2,
  },
  appSubtitle: {
    fontSize: 16,
    lineHeight: 24,
    maxWidth: 680,
  },
  actions: {
    width: '100%',
    maxWidth: 960,
    alignSelf: 'center',
    gap: 16,
  },
  actionsWide: {
    flexDirection: 'row',
  },
  card: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    gap: 12,
    minHeight: 220,
    justifyContent: 'space-between',
  },
  cardWide: {
    flex: 1,
  },
  cardPressed: {
    opacity: 0.92,
    transform: [{ scale: 0.99 }],
  },
  cardKicker: {
    fontSize: 12,
    fontWeight: '700',
    letterSpacing: 1.2,
    textTransform: 'uppercase',
  },
  cardTitle: {
    fontSize: 24,
    fontWeight: '800',
    lineHeight: 30,
  },
  cardDescription: {
    fontSize: 15,
    lineHeight: 22,
  },
  cardAction: {
    fontSize: 15,
    fontWeight: '700',
  },
  footer: {
    alignItems: 'center',
    paddingTop: 8,
  },
  footerText: {
    fontSize: 12,
    textAlign: 'center',
  },
});
