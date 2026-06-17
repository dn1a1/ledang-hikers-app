import { requestCertificate } from '@/utils/certificate';
import { useState } from 'react';
import {
  ActivityIndicator,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

type SubmitState = {
  type: 'idle' | 'success' | 'error';
  message: string;
  serialNumber?: string;
};

export default function CertificateScreen() {
  const { scheme, theme } = useAppTheme();
  const isDark = scheme === 'dark';
  const colors = theme.colors;
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [submitState, setSubmitState] = useState<SubmitState>({
    type: 'idle',
    message: '',
  });

  const handleSubmit = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    console.log('CERTIFICATE ENTERED EMAIL:', normalizedEmail);
    setSubmitState({ type: 'idle', message: '' });

    if (!emailRegex.test(normalizedEmail)) {
      setSubmitState({
        type: 'error',
        message: 'Please enter a valid registered email address.',
      });
      return;
    }

    try {
      setLoading(true);
      const result = await requestCertificate(normalizedEmail);

      setSubmitState({
        type: 'success',
        message: result.message,
        serialNumber: result.serialNumber,
      });
      setEmail('');
    } catch (error) {
      console.log('CERTIFICATE SUBMIT ERROR:', error);
      setSubmitState({
        type: 'error',
        message:
          error instanceof Error
            ? error.message
            : 'Invalid response from certificate service.',
      });
    } finally {
      setLoading(false);
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={[styles.safeArea, { backgroundColor: colors.background }]}
    >
      <ScrollView
        contentContainerStyle={styles.container}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.shell}>
          <View
            style={[
              styles.hero,
              {
                backgroundColor: isDark ? colors.sidebar : colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <View
              style={[
                styles.badge,
                {
                  backgroundColor: isDark ? colors.accent : colors.sidebar,
                },
              ]}
            >
              <Text style={[styles.badgeText, { color: colors.primary }]}>
                TrailGuard
              </Text>
            </View>

            <Text style={[styles.title, { color: colors.foreground }]}>
              Digital Certificate
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Receive your Gunung Ledang hiking certificate with a cleaner,
              theme-aware request flow.
            </Text>

            <View style={styles.form}>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>
                Email Address
              </Text>
              <TextInput
                style={[
                  styles.input,
                  {
                    backgroundColor: colors.input,
                    borderColor: colors.border,
                    color: colors.foreground,
                  },
                ]}
                value={email}
                onChangeText={setEmail}
                placeholder="you@example.com"
                placeholderTextColor={colors.mutedForeground}
                keyboardType="email-address"
                autoCapitalize="none"
                autoCorrect={false}
                textContentType="emailAddress"
                editable={!loading}
              />

              <Pressable
                style={({ pressed }) => [
                  styles.button,
                  { backgroundColor: colors.primary },
                  loading && styles.buttonDisabled,
                  pressed && !loading && styles.buttonPressed,
                ]}
                onPress={handleSubmit}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color={colors.primaryForeground} />
                ) : (
                  <Text
                    style={[
                      styles.buttonText,
                      { color: colors.primaryForeground },
                    ]}
                  >
                    Send Certificate
                  </Text>
                )}
              </Pressable>
            </View>

            {submitState.type !== 'idle' && (
              <View
                style={[
                  styles.message,
                  submitState.type === 'success'
                    ? {
                        backgroundColor: isDark ? colors.accent : '#EAF8F0',
                        borderColor: isDark ? colors.border : '#BCE7CD',
                      }
                    : {
                        backgroundColor: isDark ? '#3A2024' : '#FEF2F2',
                        borderColor: isDark ? '#6E2B35' : '#FECACA',
                      },
                ]}
              >
                <Text
                  style={[
                    styles.messageText,
                    {
                      color:
                        submitState.type === 'success'
                          ? isDark
                            ? colors.foreground
                            : '#166534'
                          : isDark
                            ? '#FECACA'
                            : '#991B1B',
                    },
                  ]}
                >
                  {submitState.message}
                </Text>
                {submitState.serialNumber && (
                  <Text
                    style={[
                      styles.serialText,
                      { color: isDark ? colors.foreground : '#166534' },
                    ]}
                  >
                    Serial No: {submitState.serialNumber}
                  </Text>
                )}
              </View>
            )}
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  container: {
    flexGrow: 1,
    justifyContent: 'center',
    padding: 24,
  },
  shell: {
    width: '100%',
    maxWidth: 560,
    alignSelf: 'center',
  },
  hero: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 24,
    shadowColor: '#000',
    shadowOpacity: 0.08,
    shadowRadius: 18,
    shadowOffset: { width: 0, height: 8 },
    elevation: 4,
  },
  badge: {
    alignSelf: 'flex-start',
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 6,
    marginBottom: 18,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '800',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  title: {
    fontSize: 30,
    fontWeight: '900',
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  form: {
    marginTop: 26,
  },
  label: {
    fontSize: 13,
    fontWeight: '800',
    letterSpacing: 0.5,
    marginBottom: 8,
    textTransform: 'uppercase',
  },
  input: {
    borderWidth: 1.5,
    borderRadius: 14,
    fontSize: 16,
    marginBottom: 14,
    padding: 14,
  },
  button: {
    alignItems: 'center',
    borderRadius: 16,
    justifyContent: 'center',
    minHeight: 54,
    paddingVertical: 15,
  },
  buttonPressed: {
    opacity: 0.9,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '800',
  },
  message: {
    borderRadius: 14,
    borderWidth: 1,
    marginTop: 18,
    padding: 14,
  },
  messageText: {
    fontSize: 14,
    lineHeight: 20,
  },
  serialText: {
    fontSize: 12,
    fontWeight: '800',
    marginTop: 6,
  },
});
