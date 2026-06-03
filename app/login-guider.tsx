import { supabase } from '@/utils/supabase';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

export default function LoginGuiderPage() {
  const router = useRouter();
  const { theme } = useAppTheme();
  const colors = theme.colors;
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleLogin = async () => {
    if (!username || !password) {
      Alert.alert('Ralat', 'Sila isi username dan password');
      return;
    }

    try {
      setLoading(true);

      const { data, error } = await supabase
        .from('users')
        .select('id, role')
        .eq('username', username)
        .eq('password', password)
        .eq('role', 'guider')
        .single();

      if (error || !data) {
        Alert.alert('Login gagal', 'Username atau password salah');
        return;
      }

      Alert.alert('Berjaya', 'Login guider berjaya');
      router.replace({
        pathname: '/guider-dashboard',
        params: { user_id: data.id },
      });
    } catch (err) {
      console.error('LOGIN ERROR:', err);
      Alert.alert('Ralat', 'Ralat semasa login');
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.safeArea}
      >
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          keyboardShouldPersistTaps="handled"
        >
          <View style={styles.shell}>
            <View style={styles.hero}>
              <Text style={[styles.kicker, { color: colors.chart2 }]}>
                TrailGuard
              </Text>
              <Text style={[styles.title, { color: colors.foreground }]}>
                Guider Login
              </Text>
              <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
                A refreshed guider sign-in screen with cleaner hierarchy and
                full theme support.
              </Text>
            </View>

            <View
              style={[
                styles.card,
                {
                  backgroundColor: colors.card,
                  borderColor: colors.border,
                },
              ]}
            >
              <Text style={[styles.label, { color: colors.mutedForeground }]}>
                Username
              </Text>
              <TextInput
                placeholder="Masukkan username"
                placeholderTextColor={colors.mutedForeground}
                value={username}
                onChangeText={setUsername}
                style={[
                  styles.input,
                  {
                    color: colors.foreground,
                    backgroundColor: colors.input,
                    borderColor: colors.border,
                  },
                ]}
                autoCapitalize="none"
              />

              <Text style={[styles.label, { color: colors.mutedForeground }]}>
                Password
              </Text>
              <TextInput
                placeholder="Masukkan password"
                placeholderTextColor={colors.mutedForeground}
                value={password}
                onChangeText={setPassword}
                style={[
                  styles.input,
                  {
                    color: colors.foreground,
                    backgroundColor: colors.input,
                    borderColor: colors.border,
                  },
                ]}
                secureTextEntry
              />

              <Pressable
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: colors.primary },
                  loading && styles.buttonDisabled,
                  pressed && !loading && styles.buttonPressed,
                ]}
                onPress={handleLogin}
                disabled={loading}
              >
                <Text style={[styles.buttonText, { color: colors.primaryForeground }]}>
                  {loading ? 'Log masuk...' : 'Login'}
                </Text>
              </Pressable>

              <Pressable onPress={() => router.back()}>
                <Text style={[styles.backText, { color: colors.chart2 }]}>
                  Kembali ke halaman utama
                </Text>
              </Pressable>
            </View>
          </View>
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  scrollContent: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: 20,
    paddingVertical: 28,
  },
  shell: {
    width: '100%',
    maxWidth: 460,
    alignSelf: 'center',
    gap: 18,
  },
  hero: {
    gap: 6,
  },
  kicker: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 1.1,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    borderRadius: 20,
    borderWidth: 1,
    padding: 20,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 14,
    elevation: 4,
    gap: 10,
  },
  label: {
    fontSize: 13,
    fontWeight: '700',
    letterSpacing: 0.4,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 14,
    paddingVertical: 14,
    fontSize: 16,
    marginBottom: 6,
  },
  button: {
    paddingVertical: 15,
    borderRadius: 16,
    alignItems: 'center',
    marginTop: 6,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    fontSize: 17,
    fontWeight: '700',
  },
  backText: {
    textAlign: 'center',
    marginTop: 6,
    fontSize: 14,
    fontWeight: '600',
  },
});
