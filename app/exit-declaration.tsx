import { supabase } from '@/utils/supabase';
import { requestCertificate } from '@/utils/certificate';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Modal,
  Pressable,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

type Item = {
  id: number;
  item_type: string;
  entry_quantity: number;
  exit_quantity: number;
};

export default function ExitDeclarationScreen() {
  const { scheme, theme } = useAppTheme();
  const isDark = scheme === 'dark';
  const colors = theme.colors;
  const [items, setItems] = useState<Item[]>([]);
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [certificateLoading, setCertificateLoading] = useState(false);
  const [certificateModalVisible, setCertificateModalVisible] = useState(false);
  const [declarationId, setDeclarationId] = useState<number | null>(null);
  const router = useRouter();

  useEffect(() => {
    const loadData = async () => {
      try {
        const hiker = await AsyncStorage.getItem('hiker_id');

        if (!hiker) {
          router.replace('/daftar');
          return;
        }

        const { data: hikerProfile, error: hikerProfileError } = await supabase
          .from('hikers')
          .select('email')
          .eq('id', hiker)
          .maybeSingle();

        if (!hikerProfileError && hikerProfile?.email) {
          setEmail(String(hikerProfile.email).trim().toLowerCase());
        }

        const { data: declaration, error } = await supabase
          .from('declarations')
          .select('id')
          .eq('hiker_id', hiker)
          .eq('status', 'IN_PROGRESS')
          .maybeSingle();

        if (error || !declaration) {
          Alert.alert(
            'Tiada Declaration',
            'Sila lengkapkan Entry Declaration terlebih dahulu'
          );
          return;
        }

        setDeclarationId(declaration.id);

        const { data: itemsData, error: itemsError } = await supabase
          .from('declaration_items')
          .select('id, item_type, entry_quantity, exit_quantity')
          .eq('declaration_id', declaration.id);

        if (itemsError || !itemsData) {
          Alert.alert('Ralat', 'Gagal ambil item declaration');
          return;
        }

        setItems(
          itemsData.map((i) => ({
            ...i,
            exit_quantity: i.exit_quantity ?? i.entry_quantity,
          }))
        );
      } finally {
        setLoading(false);
      }
    };

    loadData();
  }, [router]);

  const calculatePenalty = () => {
    let missing = 0;

    items.forEach((item) => {
      if (item.exit_quantity < item.entry_quantity) {
        missing += item.entry_quantity - item.exit_quantity;
      }
    });

    return missing * 5;
  };

  const closeCertificateModal = () => {
    if (certificateLoading) return;
    setCertificateModalVisible(false);
  };

  const handleRequestCertificate = async () => {
    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

    if (!emailRegex.test(normalizedEmail)) {
      Alert.alert('Email Tidak Sah', 'Sila masukkan alamat email yang sah.');
      return;
    }

    try {
      setCertificateLoading(true);
      await requestCertificate(normalizedEmail);

      setCertificateModalVisible(false);
      Alert.alert(
        'Permintaan Berjaya',
        'Your digital certificate has been sent to your email.'
      );
    } catch (error) {
      const message =
        error instanceof Error
          ? error.message
          : 'Certificate generation failed. Please try again.';

      Alert.alert('Permintaan Gagal', message);
    } finally {
      setCertificateLoading(false);
    }
  };

  const handleSubmit = async () => {
    if (!declarationId) return;

    Alert.alert('Sahkan Tamat Pendakian', 'Adakah semua barang telah disemak?', [
      { text: 'Batal', style: 'cancel' },
      {
        text: 'Sahkan',
        style: 'destructive',
        onPress: async () => {
          try {
            setSubmitting(true);

            const hikerId = await AsyncStorage.getItem('hiker_id');

            if (!hikerId) {
              Alert.alert('Ralat', 'Hiker tidak dijumpai');
              return;
            }

            for (const item of items) {
              const { error: itemError } = await supabase
                .from('declaration_items')
                .update({ exit_quantity: item.exit_quantity })
                .eq('id', item.id);

              if (itemError) throw itemError;
            }

            const { error: declarationError } = await supabase
              .from('declarations')
              .update({
                status: 'COMPLETED',
                exit_submitted_at: new Date().toISOString(),
                penalty_amount: calculatePenalty(),
              })
              .eq('id', declarationId);

            if (declarationError) throw declarationError;

            await AsyncStorage.setItem('tracking_active', 'false');

            const { error: locationError } = await supabase
              .from('lokasi_pendaki')
              .update({
                tracking_status: 'COMPLETED',
                stopped_at: new Date().toISOString(),
              })
              .eq('hiker_id', hikerId);

            if (locationError) throw locationError;

            await AsyncStorage.multiRemove(['hiker_id', 'session_id']);

            Alert.alert('Pendakian Tamat', `Penalty: RM ${calculatePenalty()}`, [
              {
                text: 'OK',
                onPress: () => {
                  router.replace('/(tabs)');
                },
              },
            ]);
          } catch (err) {
            console.log('EXIT DECLARATION ERROR:', err);
            Alert.alert('Ralat', 'Gagal simpan exit declaration');
          } finally {
            setSubmitting(false);
          }
        },
      },
    ]);
  };

  if (loading) {
    return (
      <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
        <View style={styles.center}>
          <Text style={[styles.loadingText, { color: colors.mutedForeground }]}>
            Memuatkan declaration...
          </Text>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={[styles.safeArea, { backgroundColor: colors.background }]}>
      <ScrollView contentContainerStyle={styles.scrollContent}>
        <View style={styles.shell}>
          <View style={styles.header}>
            <Text style={[styles.title, { color: colors.foreground }]}>
              Exit Declaration
            </Text>
            <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
              Semak semula item yang dibawa keluar untuk kiraan penalti yang
              lebih jelas dan mudah dibaca.
            </Text>
          </View>

          {items.map((item) => (
            <View
              key={item.id}
              style={[
                styles.card,
                { backgroundColor: colors.card, borderColor: colors.border },
              ]}
            >
              <Text style={[styles.itemName, { color: colors.cardForeground }]}>
                {item.item_type}
              </Text>
              <Text style={[styles.label, { color: colors.mutedForeground }]}>
                Masuk: {item.entry_quantity}
              </Text>

              <TextInput
                style={[
                  styles.input,
                  {
                    borderColor: colors.border,
                    backgroundColor: colors.input,
                    color: colors.foreground,
                  },
                ]}
                keyboardType="number-pad"
                value={String(item.exit_quantity)}
                onChangeText={(v) => {
                  const val = Number(v) || 0;

                  setItems((prev) =>
                    prev.map((i) =>
                      i.id === item.id ? { ...i, exit_quantity: val } : i
                    )
                  );
                }}
              />
            </View>
          ))}

          <View
            style={[
              styles.summary,
              {
                backgroundColor: isDark ? '#351c20' : '#fff1f1',
                borderColor: isDark ? '#5a2a32' : '#ffd3d3',
              },
            ]}
          >
            <Text style={[styles.summaryLabel, { color: colors.destructive }]}>
              Anggaran penalti
            </Text>
            <Text style={[styles.summaryText, { color: colors.destructive }]}>
              RM {calculatePenalty()}
            </Text>
          </View>

          <Pressable
            style={({ pressed }) => [
              styles.button,
              {
                backgroundColor: isDark ? colors.card : colors.sidebar,
                borderColor: colors.border,
                borderWidth: 1,
              },
              pressed && { opacity: 0.92 },
            ]}
            disabled={submitting}
            onPress={() => setCertificateModalVisible(true)}
          >
            <Text style={[styles.secondaryButtonText, { color: colors.foreground }]}>
              Request Digital Certificate
            </Text>
          </Pressable>

          <Pressable
            style={({ pressed }) => [
              styles.button,
              { backgroundColor: colors.primary },
              submitting && styles.buttonDisabled,
              pressed && !submitting && styles.buttonPressed,
            ]}
            disabled={submitting}
            onPress={handleSubmit}
          >
            <Text style={[styles.buttonText, { color: colors.primaryForeground }]}>
              {submitting ? 'Menyimpan...' : 'Sahkan Tamat Pendakian'}
            </Text>
          </Pressable>
        </View>
      </ScrollView>

      <Modal
        animationType="fade"
        transparent
        visible={certificateModalVisible}
        onRequestClose={closeCertificateModal}
      >
        <View style={styles.modalBackdrop}>
          <View
            style={[
              styles.modalCard,
              {
                backgroundColor: colors.card,
                borderColor: colors.border,
              },
            ]}
          >
            <Text style={[styles.modalTitle, { color: colors.foreground }]}>
              Request Digital Certificate
            </Text>
            <Text style={[styles.modalDescription, { color: colors.mutedForeground }]}>
              Enter your registered hiking email and we will send your digital
              certificate to that inbox.
            </Text>

            <Text style={[styles.modalLabel, { color: colors.mutedForeground }]}>
              Email Address
            </Text>
            <TextInput
              style={[
                styles.input,
                styles.modalInput,
                {
                  borderColor: colors.border,
                  backgroundColor: colors.input,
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
              editable={!certificateLoading}
            />

            <View style={styles.modalActions}>
              <Pressable
                style={({ pressed }) => [
                  styles.modalSecondaryButton,
                  {
                    backgroundColor: isDark ? colors.accent : colors.sidebar,
                    borderColor: colors.border,
                  },
                  pressed && !certificateLoading && { opacity: 0.92 },
                ]}
                onPress={closeCertificateModal}
                disabled={certificateLoading}
              >
                <Text
                  style={[
                    styles.modalSecondaryButtonText,
                    { color: colors.foreground },
                  ]}
                >
                  Cancel
                </Text>
              </Pressable>

              <Pressable
                style={({ pressed }) => [
                  styles.modalPrimaryButton,
                  { backgroundColor: colors.primary },
                  certificateLoading && styles.buttonDisabled,
                  pressed && !certificateLoading && styles.buttonPressed,
                ]}
                onPress={handleRequestCertificate}
                disabled={certificateLoading}
              >
                {certificateLoading ? (
                  <ActivityIndicator color={colors.primaryForeground} />
                ) : (
                  <Text
                    style={[
                      styles.modalPrimaryButtonText,
                      { color: colors.primaryForeground },
                    ]}
                  >
                    Request
                  </Text>
                )}
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
  },
  center: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  loadingText: {
    fontSize: 15,
  },
  scrollContent: {
    flexGrow: 1,
    paddingHorizontal: 18,
    paddingVertical: 20,
  },
  shell: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
  },
  header: {
    marginBottom: 18,
    gap: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: '900',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  card: {
    padding: 16,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    shadowColor: '#000',
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 2,
  },
  itemName: {
    fontSize: 16,
    fontWeight: '700',
  },
  label: {
    marginTop: 8,
    fontSize: 14,
  },
  input: {
    marginTop: 12,
    borderWidth: 1,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 12,
    fontSize: 16,
  },
  summary: {
    marginVertical: 8,
    padding: 18,
    borderRadius: 18,
    borderWidth: 1,
  },
  summaryLabel: {
    fontSize: 12,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  summaryText: {
    marginTop: 4,
    fontSize: 26,
    fontWeight: '900',
  },
  button: {
    borderRadius: 18,
    alignItems: 'center',
    paddingVertical: 16,
    marginTop: 10,
  },
  buttonPressed: {
    opacity: 0.92,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: {
    fontSize: 16,
    fontWeight: '800',
  },
  secondaryButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(15, 23, 42, 0.42)',
    justifyContent: 'center',
    padding: 20,
  },
  modalCard: {
    borderRadius: 24,
    borderWidth: 1,
    padding: 22,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.14,
    shadowRadius: 18,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: '900',
  },
  modalDescription: {
    fontSize: 14,
    lineHeight: 21,
  },
  modalLabel: {
    marginTop: 4,
    fontSize: 13,
    fontWeight: '700',
    textTransform: 'uppercase',
    letterSpacing: 0.8,
  },
  modalInput: {
    marginTop: 0,
    marginBottom: 0,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 4,
  },
  modalSecondaryButton: {
    flex: 1,
    borderRadius: 16,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  modalSecondaryButtonText: {
    fontSize: 15,
    fontWeight: '700',
  },
  modalPrimaryButton: {
    flex: 1,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
  },
  modalPrimaryButtonText: {
    fontSize: 15,
    fontWeight: '800',
  },
});
