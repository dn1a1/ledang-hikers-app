import AsyncStorage from "@react-native-async-storage/async-storage";
import { CameraView, useCameraPermissions } from "expo-camera";
import { useRouter } from "expo-router";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const API_BASE = "https://ledang-hikers.vercel.app";

type Step = "start" | "scan" | "form";

const MEDICAL_OPTIONS = [
  { label: "None", value: "None" },
  { label: "Asthma", value: "Asthma" },
  { label: "Diabetes", value: "Diabetes" },
  { label: "High Blood Pressure", value: "High Blood Pressure" },
  { label: "Heart Disease", value: "Heart Disease" },
  { label: "Allergies", value: "Allergies" },
  { label: "Other", value: "Other" },
];

export default function DaftarScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  /* ================= STATE ================= */
  const [step, setStep] = useState<Step>("start");
  const [permission, requestPermission] = useCameraPermissions();

  const [sessionId, setSessionId] = useState<string | null>(null);
  const [scanned, setScanned] = useState(false);
  const scannedRef = useRef(false);

  // Personal info
  const [name, setName] = useState("");
  const [ic, setIC] = useState("");
  const [phone, setPhone] = useState("");
  const [email, setEmail] = useState("");
  const [age, setAge] = useState("");
  const [address, setAddress] = useState("");

  // Medical
  const [medicalCondition, setMedicalCondition] = useState("None");
  const [medicalConditionOther, setMedicalConditionOther] = useState("");

  // Emergency / Waris
  const [emergencyName, setEmergencyName] = useState("");
  const [emergencyPhone, setEmergencyPhone] = useState("");
  const [emergencyRelationship, setEmergencyRelationship] = useState("");

  const [loading, setLoading] = useState(false);

  /* ================= DEBUG ================= */
  useEffect(() => {
    console.log("🧭 ROUTER READY:", !!router);
  }, [router]);
  useEffect(() => {
    console.log("📍 STEP CHANGED:", step);
  }, [step]);
  useEffect(() => {
    console.log("🆔 SESSION ID:", sessionId);
  }, [sessionId]);

  /* ================= QR SCAN ================= */
  const handleScanQR = async ({ data }: { data: string }) => {
    if (scanned || scannedRef.current) return;

    scannedRef.current = true;
    setScanned(true);

    try {
      console.log("📸 RAW QR:", data);
      const parsed = JSON.parse(data.trim());
      console.log("📦 PARSED QR:", parsed);

      if (parsed.type !== "LEDANG_CHECKIN") {
        Alert.alert("Wrong QR", "Please scan the Check-in QR only.");
        scannedRef.current = false;
        setScanned(false);
        return;
      }

      if (!parsed.session_id)
        throw new Error("QR does not contain session_id");

      console.log("🌍 Resolving QR session...");
      const res = await fetch(`${API_BASE}/api/location/qr/resolve`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: parsed.session_id }),
      });

      const text = await res.text();
      console.log("🌐 RAW SERVER RESPONSE:", text);
      const result = JSON.parse(text);

      if (!res.ok) throw new Error(result?.message || "QR not active");

      console.log("✅ QR RESOLVED:", result.data);
      setSessionId(result.data.id);
      setStep("form");
    } catch (err: any) {
      console.log("❌ QR SCAN ERROR:", err?.message || err);
      scannedRef.current = false;
      setScanned(false);
      Alert.alert(
        "Invalid QR",
        err?.message || "Please scan a valid hiking QR.",
      );
    }
  };

  /* ================= SUBMIT ================= */
  const handleSubmit = async () => {
    console.log("📨 SUBMIT STARTED");

    const trimmedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    const trimmedName = name.trim();
    const trimmedIC = ic.trim();
    const trimmedPhone = phone.trim();
    const trimmedAddress = address.trim();
    const trimmedEmergencyName = emergencyName.trim();
    const trimmedEmergencyPhone = emergencyPhone.trim();
    const trimmedEmergencyRelationship = emergencyRelationship.trim();
    const finalMedical =
      medicalCondition === "Other" ? "Other" : medicalCondition;
    const finalMedicalOther =
      medicalCondition === "Other" ? medicalConditionOther.trim() : "";

    if (
      !trimmedName ||
      !trimmedIC ||
      !trimmedPhone ||
      !trimmedEmail ||
      !age ||
      !trimmedAddress ||
      !trimmedEmergencyName ||
      !trimmedEmergencyPhone ||
      !trimmedEmergencyRelationship ||
      !sessionId ||
      (medicalCondition === "Other" && !medicalConditionOther.trim())
    ) {
      console.log("⛔ FORM INCOMPLETE");
      Alert.alert(
        "Incomplete Information",
        "Please fill in all required fields.",
      );
      return;
    }

    if (!emailRegex.test(trimmedEmail)) {
      Alert.alert(
        "Invalid Email",
        "Please enter a valid email address.",
      );
      return;
    }

    try {
      setLoading(true);
      console.log("🌍 Sending registration request...");
      console.log("EMAIL SENT TO API:", trimmedEmail);
      console.log("REGISTER API URL:", `${API_BASE}/api/daftar`);

      const payload = {
        name: trimmedName,
        ic: trimmedIC,
        phone: trimmedPhone,
        email: trimmedEmail,
        emergency_contact: trimmedEmergencyPhone,
        age: parseInt(age, 10),
        address: trimmedAddress,
        medical_condition: finalMedical,
        medical_condition_other: finalMedicalOther,
        emergency_name: trimmedEmergencyName,
        emergency_phone: trimmedEmergencyPhone,
        emergency_relationship: trimmedEmergencyRelationship,
        session_id: sessionId,
      };

      const res = await fetch(`${API_BASE}/api/daftar`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });

      const result = await res.json();
      console.log("📩 REGISTER RESPONSE:", result);

      const hiker = result?.data?.[0];

      if (!res.ok || !hiker?.id) {
        console.log("❌ REGISTER FAILED - invalid response shape");
        Alert.alert("Error", result?.message || "Registration failed.");
        return;
      }

      const hikerId = hiker.id;
      console.log("🆔 HIKER ID:", hikerId);

      await AsyncStorage.multiSet([
        ["hiker_id", String(hikerId)],
        ["session_id", String(sessionId)],
      ]);

      console.log("💾 AsyncStorage saved successfully");

      Alert.alert(
        "Registration Successful",
        "Please complete the declaration before starting the hike.",
        [
          {
            text: "Continue",
            onPress: () => {
              console.log("🚀 USER CONFIRMED, NAVIGATING");
              router.replace("/declaration-entry");
            },
          },
        ],
        { cancelable: false },
      );
    } catch (err) {
      console.log("❌ DAFTAR ERROR:", err);
      Alert.alert("Error", "Network error.");
    } finally {
      setLoading(false);
      console.log("📨 SUBMIT FINISHED");
    }
  };

  /* ================= UI ================= */
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: "#F7F9F4" }} edges={['top', 'bottom']}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1, backgroundColor: "#F7F9F4" }}
      >
      {/* ── START SCREEN ── */}
      {step === "start" && (
        <View style={[styles.startContainer, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom + 24, 24) }]}>
          <View style={styles.startCard}>
            <Text style={styles.startEmoji}>🏔️</Text>
            <Text style={styles.startTitle}>Ledang Hikers</Text>
            <Text style={styles.startSubtitle}>
              Register to start your hike safely.
            </Text>
            <Pressable
              style={({ pressed }) => [
                styles.primaryBtn,
                pressed && { opacity: 0.85 },
              ]}
              onPress={() => {
                console.log("▶️ START CLICKED");
                scannedRef.current = false;
                setScanned(false);
                setSessionId(null);
                setStep("scan");
              }}
            >
              <Text style={styles.primaryBtnText}>Start Hike →</Text>
            </Pressable>
          </View>
        </View>
      )}

      {/* ── SCAN SCREEN ── */}
      {step === "scan" && (
        <View style={{ flex: 1 }}>
          {!permission?.granted ? (
            <View style={[styles.startContainer, { paddingTop: insets.top + 24, paddingBottom: Math.max(insets.bottom + 24, 24) }]}>
              <View style={styles.startCard}>
                <Text style={styles.startEmoji}>📷</Text>
                <Text style={styles.startTitle}>Camera Permission</Text>
                <Text style={styles.startSubtitle}>
                  We need camera access to scan the Check-in QR.
                </Text>
                <Pressable
                  style={({ pressed }) => [
                    styles.primaryBtn,
                    pressed && { opacity: 0.85 },
                  ]}
                  onPress={() => {
                    console.log("📷 REQUEST CAMERA PERMISSION");
                    requestPermission();
                  }}
                >
                  <Text style={styles.primaryBtnText}>Allow Camera</Text>
                </Pressable>
              </View>
            </View>
          ) : !scanned ? (
            <View style={{ flex: 1 }}>
              <CameraView
                style={{ flex: 1 }}
                barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
                onBarcodeScanned={handleScanQR}
              />
              <View style={[styles.scanOverlay, { bottom: Math.max(insets.bottom + 24, 40) }]}>
                <Text style={styles.scanHint}>
                  Point camera at Check-in QR
                </Text>
              </View>
            </View>
          ) : null}
        </View>
      )}

      {/* ── FORM SCREEN ── */}
      {step === "form" && (
        <ScrollView
          contentContainerStyle={[
            styles.formScroll,
            { paddingTop: Math.max(insets.top + 12, 20), paddingBottom: Math.max(insets.bottom + 32, 48) },
          ]}
          keyboardShouldPersistTaps="handled"
        >
          {/* Header */}
          <View style={styles.formHeader}>
            <Text style={styles.formHeaderEmoji}>📋</Text>
            <Text style={styles.formHeaderTitle}>Registration Form</Text>
            <Text style={styles.formHeaderSub}>
              Fill in all details accurately before hiking.
            </Text>
          </View>

          {/* ── SECTION 1: Maklumat Peribadi ── */}
          <View style={styles.section}>
            <View style={styles.sectionLabelRow}>
              <Text style={styles.sectionIcon}>👤</Text>
              <Text style={styles.sectionTitle}>Personal Information</Text>
            </View>

            <Text style={styles.fieldLabel}>Full Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Ahmad bin Ali"
              placeholderTextColor="#AABCA0"
              value={name}
              onChangeText={setName}
            />

            <Text style={styles.fieldLabel}>ID Card No. / Permit *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 900101-14-5678"
              placeholderTextColor="#AABCA0"
              value={ic}
              onChangeText={setIC}
              keyboardType="numeric"
            />

            <View style={styles.row}>
              <View style={{ flex: 1, marginRight: 8 }}>
                <Text style={styles.fieldLabel}>Phone No. *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 0123456789"
                  placeholderTextColor="#AABCA0"
                  value={phone}
                  onChangeText={setPhone}
                  keyboardType="phone-pad"
                />
              </View>
              <View style={{ width: 90 }}>
                <Text style={styles.fieldLabel}>Age *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. 25"
                  placeholderTextColor="#AABCA0"
                  value={age}
                  onChangeText={setAge}
                  keyboardType="numeric"
                  maxLength={3}
                />
              </View>
            </View>

            <Text style={styles.fieldLabel}>Email Address *</Text>
            <TextInput
              style={styles.input}
              placeholder="cth. ahmad@email.com"
              placeholderTextColor="#AABCA0"
              value={email}
              onChangeText={setEmail}
              keyboardType="email-address"
              autoCapitalize="none"
              autoCorrect={false}
              textContentType="emailAddress"
            />

            <Text style={styles.fieldLabel}>Address *</Text>
            <TextInput
              style={[styles.input, styles.inputMultiline]}
              placeholder="e.g. 12, Hill Street, 83000 Batu Pahat, Johor"
              placeholderTextColor="#AABCA0"
              value={address}
              onChangeText={setAddress}
              multiline
              numberOfLines={3}
              textAlignVertical="top"
            />
          </View>

          {/* ── SECTION 2: Keadaan Kesihatan ── */}
          <View style={styles.section}>
            <View style={styles.sectionLabelRow}>
              <Text style={styles.sectionIcon}>🏥</Text>
              <Text style={styles.sectionTitle}>Medical Condition</Text>
            </View>
            <Text style={styles.fieldLabel}>
              Do you have any medical conditions? *
            </Text>

            <View style={styles.radioGroup}>
              {MEDICAL_OPTIONS.map((opt) => (
                <Pressable
                  key={opt.value}
                  style={[
                    styles.radioOption,
                    medicalCondition === opt.value &&
                      styles.radioOptionSelected,
                  ]}
                  onPress={() => setMedicalCondition(opt.value)}
                >
                  <View
                    style={[
                      styles.radioCircle,
                      medicalCondition === opt.value &&
                        styles.radioCircleSelected,
                    ]}
                  >
                    {medicalCondition === opt.value && (
                      <View style={styles.radioInner} />
                    )}
                  </View>
                  <Text
                    style={[
                      styles.radioLabel,
                      medicalCondition === opt.value &&
                        styles.radioLabelSelected,
                    ]}
                  >
                    {opt.label}
                  </Text>
                </Pressable>
              ))}
            </View>

            {medicalCondition === "Other" && (
              <>
                <Text style={styles.fieldLabel}>Specify other condition *</Text>
                <TextInput
                  style={styles.input}
                  placeholder="e.g. Sickle cell, Epilepsy..."
                  placeholderTextColor="#AABCA0"
                  value={medicalConditionOther}
                  onChangeText={setMedicalConditionOther}
                />
              </>
            )}
          </View>

          {/* ── SECTION 3: Maklumat Waris ── */}
          <View style={styles.section}>
            <View style={styles.sectionLabelRow}>
              <Text style={styles.sectionIcon}>🤝</Text>
              <Text style={styles.sectionTitle}>
                Next of Kin / Emergency Contact
              </Text>
            </View>
            <Text style={styles.sectionNote}>
              This contact will be reached in case of emergency during the hike.
            </Text>

            <Text style={styles.fieldLabel}>Next of Kin Name *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Siti binti Abu"
              placeholderTextColor="#AABCA0"
              value={emergencyName}
              onChangeText={setEmergencyName}
            />

            <Text style={styles.fieldLabel}>Next of Kin Phone No. *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. 0129876543"
              placeholderTextColor="#AABCA0"
              value={emergencyPhone}
              onChangeText={setEmergencyPhone}
              keyboardType="phone-pad"
            />

            <Text style={styles.fieldLabel}>Relationship with Next of Kin *</Text>
            <TextInput
              style={styles.input}
              placeholder="e.g. Mother, Father, Wife, Husband, Brother..."
              placeholderTextColor="#AABCA0"
              value={emergencyRelationship}
              onChangeText={setEmergencyRelationship}
            />
          </View>

          {/* ── SUBMIT ── */}
          <Pressable
            style={({ pressed }) => [
              styles.submitBtn,
              loading && styles.submitBtnDisabled,
              pressed && !loading && { opacity: 0.88 },
            ]}
            onPress={handleSubmit}
            disabled={loading}
          >
            <Text style={styles.submitBtnText}>
              {loading ? "Saving..." : "Continue to Declaration →"}
            </Text>
          </Pressable>

          <Text style={styles.disclaimer}>
            All provided information is confidential and used only for hiking
            safety purposes.
          </Text>
        </ScrollView>
      )}
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

/* ================= STYLES ================= */
const GREEN = "#2D6A35";
const GREEN_LIGHT = "#EAF2EB";
const GREEN_MID = "#4C9A56";
const TEXT = "#1A2E1C";
const TEXT_MUTED = "#6B8A6E";
const BORDER = "#C8DCC9";
const WHITE = "#FFFFFF";

const styles = StyleSheet.create({
  /* ─ Start ─ */
  startContainer: {
    flex: 1,
    backgroundColor: "#F7F9F4",
    justifyContent: "center",
    alignItems: "center",
    padding: 24,
  },
  startCard: {
    backgroundColor: WHITE,
    borderRadius: 20,
    padding: 32,
    alignItems: "center",
    width: "100%",
    maxWidth: 380,
    shadowColor: GREEN,
    shadowOpacity: 0.1,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  startEmoji: { fontSize: 52, marginBottom: 16 },
  startTitle: {
    fontSize: 26,
    fontWeight: "800",
    color: TEXT,
    marginBottom: 10,
    letterSpacing: -0.5,
  },
  startSubtitle: {
    fontSize: 15,
    color: TEXT_MUTED,
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 28,
  },

  /* ─ Primary Button ─ */
  primaryBtn: {
    backgroundColor: GREEN,
    borderRadius: 14,
    paddingVertical: 16,
    paddingHorizontal: 32,
    width: "100%",
    alignItems: "center",
  },
  primaryBtnText: {
    color: WHITE,
    fontSize: 16,
    fontWeight: "700",
    letterSpacing: 0.3,
  },

  /* ─ Scan ─ */
  scanOverlay: {
    position: "absolute",
    bottom: 40,
    left: 0,
    right: 0,
    alignItems: "center",
  },
  scanHint: {
    backgroundColor: "rgba(0,0,0,0.55)",
    color: WHITE,
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 24,
    fontSize: 14,
    fontWeight: "600",
    overflow: "hidden",
  },

  /* ─ Form ─ */
  formScroll: {
    padding: 20,
    paddingBottom: 48,
    backgroundColor: "#F7F9F4",
  },
  formHeader: {
    alignItems: "center",
    marginBottom: 24,
    paddingVertical: 24,
    backgroundColor: WHITE,
    borderRadius: 18,
    shadowColor: GREEN,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  formHeaderEmoji: { fontSize: 40, marginBottom: 8 },
  formHeaderTitle: {
    fontSize: 22,
    fontWeight: "800",
    color: TEXT,
    letterSpacing: -0.3,
  },
  formHeaderSub: {
    fontSize: 13,
    color: TEXT_MUTED,
    marginTop: 6,
    textAlign: "center",
    paddingHorizontal: 24,
  },

  /* ─ Section ─ */
  section: {
    backgroundColor: WHITE,
    borderRadius: 18,
    padding: 20,
    marginBottom: 16,
    shadowColor: GREEN,
    shadowOpacity: 0.07,
    shadowRadius: 10,
    elevation: 2,
  },
  sectionLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    marginBottom: 16,
    borderBottomWidth: 1.5,
    borderBottomColor: GREEN_LIGHT,
    paddingBottom: 12,
  },
  sectionIcon: { fontSize: 20, marginRight: 8 },
  sectionTitle: {
    fontSize: 16,
    fontWeight: "700",
    color: GREEN,
    letterSpacing: 0.2,
  },
  sectionNote: {
    fontSize: 12,
    color: TEXT_MUTED,
    backgroundColor: GREEN_LIGHT,
    borderRadius: 8,
    padding: 10,
    marginBottom: 14,
    lineHeight: 18,
  },

  /* ─ Fields ─ */
  fieldLabel: {
    fontSize: 13,
    fontWeight: "600",
    color: TEXT_MUTED,
    marginBottom: 6,
    marginTop: 4,
    textTransform: "uppercase",
    letterSpacing: 0.5,
  },
  input: {
    backgroundColor: "#F7F9F4",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 12,
    padding: 14,
    fontSize: 15,
    color: TEXT,
    marginBottom: 12,
  },
  inputMultiline: {
    minHeight: 80,
  },
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
  },

  /* ─ Radio ─ */
  radioGroup: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 12,
  },
  radioOption: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1.5,
    borderColor: BORDER,
    borderRadius: 10,
    paddingVertical: 10,
    paddingHorizontal: 14,
    backgroundColor: "#F7F9F4",
    marginBottom: 4,
  },
  radioOptionSelected: {
    borderColor: GREEN,
    backgroundColor: GREEN_LIGHT,
  },
  radioCircle: {
    width: 18,
    height: 18,
    borderRadius: 9,
    borderWidth: 2,
    borderColor: BORDER,
    marginRight: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  radioCircleSelected: {
    borderColor: GREEN,
  },
  radioInner: {
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: GREEN,
  },
  radioLabel: {
    fontSize: 14,
    color: TEXT_MUTED,
    fontWeight: "500",
  },
  radioLabelSelected: {
    color: GREEN,
    fontWeight: "700",
  },

  /* ─ Submit ─ */
  submitBtn: {
    backgroundColor: GREEN,
    borderRadius: 16,
    paddingVertical: 18,
    alignItems: "center",
    marginTop: 8,
    shadowColor: GREEN,
    shadowOpacity: 0.25,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 4,
  },
  submitBtnDisabled: {
    backgroundColor: GREEN_MID,
    opacity: 0.7,
  },
  submitBtnText: {
    color: WHITE,
    fontSize: 17,
    fontWeight: "800",
    letterSpacing: 0.4,
  },
  disclaimer: {
    fontSize: 11,
    color: TEXT_MUTED,
    textAlign: "center",
    marginTop: 20,
    lineHeight: 17,
    paddingHorizontal: 12,
  },
});
