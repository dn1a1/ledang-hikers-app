import { CameraView, useCameraPermissions } from 'expo-camera';
import { useRouter } from 'expo-router';
import React, { useRef, useState } from 'react';
import {
  Alert,
  Pressable,
  SafeAreaView,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { useAppTheme } from '@/providers/AppThemeProvider';

export default function CheckoutScanScreen() {
  const router = useRouter();
  const { scheme, theme } = useAppTheme();
  const isDark = scheme === 'dark';
  const colors = theme.colors;
  const [permission, requestPermission] = useCameraPermissions();
  const [scanned, setScanned] = useState(false);
  const scannedRef = useRef(false);

  const handleScanQR = ({ data }: { data: string }) => {
    if (scanned || scannedRef.current) return;

    scannedRef.current = true;
    setScanned(true);

    try {
      const parsed = JSON.parse(data.trim());

      if (parsed.type !== 'LEDANG_CHECKOUT' || !parsed.session_id) {
        throw new Error();
      }

      Alert.alert('QR Disahkan', 'Sila lengkapkan Exit Declaration.', [
        {
          text: 'Teruskan',
          onPress: () => router.replace('/exit-declaration'),
        },
      ]);
    } catch {
      scannedRef.current = false;
      setScanned(false);
      Alert.alert(
        'QR Tidak Sah',
        'Sila scan QR checkout yang sah daripada admin.'
      );
    }
  };

  if (!permission?.granted) {
    return (
      <SafeAreaView
        style={[styles.permissionScreen, { backgroundColor: colors.background }]}
      >
        <View
          style={[
            styles.permissionCard,
            {
              backgroundColor: colors.card,
              borderColor: colors.border,
            },
          ]}
        >
          <Text style={[styles.permissionTitle, { color: colors.foreground }]}>
            Kebenaran kamera diperlukan
          </Text>
          <Text
            style={[styles.permissionSubtitle, { color: colors.mutedForeground }]}
          >
            Benarkan akses kamera untuk imbas QR checkout sebelum tamat
            pendakian.
          </Text>
          <Pressable
            style={[styles.permissionButton, { backgroundColor: colors.primary }]}
            onPress={requestPermission}
          >
            <Text
              style={[
                styles.permissionButtonText,
                { color: colors.primaryForeground },
              ]}
            >
              Benarkan Kamera
            </Text>
          </Pressable>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: isDark ? colors.background : colors.sidebar },
      ]}
    >
      <View style={styles.header}>
        <Text style={[styles.title, { color: colors.foreground }]}>
          Scan QR Checkout
        </Text>
        <Text style={[styles.subtitle, { color: colors.mutedForeground }]}>
          Halakan kamera ke kod QR sesi checkout yang diberikan oleh admin.
        </Text>
      </View>

      <View
        style={[
          styles.cameraShell,
          {
            borderColor: colors.border,
            backgroundColor: isDark ? '#000000' : colors.card,
          },
        ]}
      >
        {!scanned && (
          <CameraView
            style={styles.camera}
            barcodeScannerSettings={{ barcodeTypes: ['qr'] }}
            onBarcodeScanned={handleScanQR}
          />
        )}
        <View pointerEvents="none" style={styles.overlay}>
          <View style={[styles.frame, { borderColor: colors.chart1 }]} />
          <Text
            style={[
              styles.overlayText,
              {
                color: colors.foreground,
                backgroundColor: isDark
                  ? 'rgba(11,11,17,0.78)'
                  : 'rgba(245,247,255,0.88)',
              },
            ]}
          >
            Pastikan keseluruhan kod QR berada dalam bingkai.
          </Text>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    paddingHorizontal: 16,
    paddingTop: 16,
    paddingBottom: 24,
    gap: 18,
  },
  permissionScreen: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  permissionCard: {
    width: '100%',
    maxWidth: 420,
    borderRadius: 20,
    padding: 22,
    gap: 10,
    borderWidth: 1,
  },
  permissionTitle: {
    fontSize: 24,
    fontWeight: '800',
  },
  permissionSubtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  permissionButton: {
    marginTop: 8,
    borderRadius: 14,
    alignItems: 'center',
    paddingVertical: 14,
  },
  permissionButtonText: {
    fontSize: 16,
    fontWeight: '700',
  },
  header: {
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    gap: 8,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
  },
  subtitle: {
    fontSize: 15,
    lineHeight: 22,
  },
  cameraShell: {
    flex: 1,
    width: '100%',
    maxWidth: 720,
    alignSelf: 'center',
    borderRadius: 24,
    overflow: 'hidden',
    borderWidth: 1,
    minHeight: 320,
  },
  camera: {
    flex: 1,
  },
  overlay: {
    ...StyleSheet.absoluteFillObject,
    justifyContent: 'center',
    alignItems: 'center',
    gap: 18,
    paddingHorizontal: 20,
  },
  frame: {
    width: '72%',
    aspectRatio: 1,
    maxWidth: 280,
    borderRadius: 24,
    borderWidth: 3,
    backgroundColor: 'transparent',
  },
  overlayText: {
    textAlign: 'center',
    fontSize: 14,
    lineHeight: 20,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 999,
  },
});
