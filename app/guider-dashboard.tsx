import { useLocalSearchParams, useRouter } from "expo-router"
import { useCallback, useEffect, useRef, useState } from "react"
import * as Battery from "expo-battery"
import * as Location from "expo-location"
import {
  View,
  Text,
  StyleSheet,
  Image,
  ActivityIndicator,
  TouchableOpacity,
  ScrollView,
  Modal,
  Alert,
  TextInput,
  AppState,
  Vibration,
} from "react-native"
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context"
import { supabase } from "@/utils/supabase"
import QRCode from "react-native-qrcode-svg"
import { QrCode, User, Mountain, MapPin, Users, Clock, Shield, X, Navigation, AlertTriangle } from "lucide-react-native"

/* ================= TYPES ================= */
type Guider = {
  id: string
  user_id: string
  name: string
  phone: string
  age: number
  experience: string
  photo_url: string | null
}

type ActiveHikerRaw = {
  hiker_id: number
  tracking_status: string
  updated_at: string | null
  hikers: { id: number; name: string; email: string | null } | { id: number; name: string; email: string | null }[] | null
}

type ActiveHiker = {
  hiker_id: number
  hiker: { name: string; email: string | null }
}

type GuiderLocation = {
  latitude: number
  longitude: number
  updated_at: string
} | null

type EmergencyAlertBasic = {
  id: number
  emergency_type: string
  hiker_id: number | null
  hikerName: string
}

/* ================= COMPONENT ================= */
export default function GuiderDashboard() {
  const router = useRouter()
  const insets = useSafeAreaInsets()
  const params = useLocalSearchParams()
  const user_id = Array.isArray(params.user_id) ? params.user_id[0] : params.user_id

  const [loading, setLoading] = useState(true)
  const [guider, setGuider] = useState<Guider | null>(null)
  const [showQR, setShowQR] = useState(false)
  const [sessionQR, setSessionQR] = useState<string | null>(null)
  const [sessionQRType, setSessionQRType] = useState<string | null>(null)
  const [sessionId, setSessionId] = useState<string | null>(null)
  const [activeHikers, setActiveHikers] = useState<ActiveHiker[]>([])
  const [currentLocation, setCurrentLocation] = useState<GuiderLocation>(null)
  const [isEndingHike, setIsEndingHike] = useState(false)
  const [elapsedTime, setElapsedTime] = useState(0)
  const [sessionStartTime, setSessionStartTime] = useState<Date | null>(null)

  const activeHikersRef = useRef<ActiveHiker[]>([])
  const shownEmergencyIds = useRef<Set<number>>(new Set())
  const [emergencyModal, setEmergencyModal] = useState<{
    visible: boolean
    alert: EmergencyAlertBasic | null
    message: string
    sending: boolean
    sent: boolean
  }>({ visible: false, alert: null, message: '', sending: false, sent: false })

  const guiderId = guider?.id

  /* ================= TIMER ================= */
  useEffect(() => {
    if (!sessionId) return
    if (!sessionStartTime) setSessionStartTime(new Date())

    const timer = setInterval(() => {
      setElapsedTime(prev => prev + 1)
    }, 1000)

    return () => clearInterval(timer)
  }, [sessionId, sessionStartTime])

  useEffect(() => {
    activeHikersRef.current = activeHikers
  }, [activeHikers])

  const formatElapsed = (seconds: number) => {
    const h = Math.floor(seconds / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = seconds % 60
    return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
  }

  /* ================= LOAD GUIDER + SESSION ================= */
  useEffect(() => {
    if (typeof user_id !== "string") return

    const loadProfile = async () => {
      try {
        const { data: guiderData } = await supabase
          .from("guiders")
          .select("*")
          .eq("user_id", user_id)
          .single()

        if (!guiderData) {
          router.replace("/login-guider")
          return
        }

        setGuider(guiderData)

        const { data: qrSession } = await supabase
          .from("qr_sessions")
          .select("id, qr_value, qr_type")
          .eq("guider_id", guiderData.id)
          .eq("status", "Active")
          .order("created_at", { ascending: false })
          .limit(1)
          .single()

        if (qrSession) {
          setSessionQR(qrSession.qr_value)
          setSessionQRType(qrSession.qr_type)
          setSessionId(qrSession.id)
        }
      } finally {
        setLoading(false)
      }
    }

    loadProfile()
  }, [router, user_id])

  /* ================= REALTIME QR SESSION ================= */
  useEffect(() => {
    if (!guiderId) return

    const channel = supabase
      .channel("qr-session-realtime")
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "qr_sessions" }, (payload) => {
        const newSession = payload.new as { id?: string; guider_id?: string; qr_value?: string | null; qr_type?: string | null; status?: string | null }
        if (newSession.guider_id !== guiderId || newSession.status !== "Active") return
        setSessionId(newSession.id ?? null)
        setSessionQR(newSession.qr_value ?? null)
        setSessionQRType(newSession.qr_type ?? null)
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "qr_sessions" }, (payload) => {
        const updatedSession = payload.new as { id?: string; qr_value?: string | null; qr_type?: string | null; status?: string | null }
        if (updatedSession.id !== sessionId) return
        if (updatedSession.status !== "Active") {
          setSessionQR(null); setSessionQRType(null); setSessionId(null)
          return
        }
        setSessionQR(updatedSession.qr_value ?? null)
        setSessionQRType(updatedSession.qr_type ?? null)
      })
      .subscribe()

    return () => { supabase.removeChannel(channel) }
  }, [guiderId, sessionId])

  /* ================= GUIDER LOCATION TRACKING ================= */
  useEffect(() => {
    if (!guiderId || !sessionId) return

    let interval: ReturnType<typeof setInterval> | null = null
    let isMounted = true

    const updateGuiderLocation = async () => {
      try {
        const location = await Location.getCurrentPositionAsync({
          accuracy: Location.Accuracy.Balanced,
        })
        if (!isMounted) return

        setCurrentLocation({
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          updated_at: new Date().toISOString(),
        })

        const battery = await Battery.getBatteryLevelAsync()
        const batteryPercent = battery >= 0 ? Math.floor(battery * 100) : null
        const locationPayload = {
          guider_id: guiderId,
          hiker_id: null,
          session_id: sessionId,
          role: "GUIDER",
          latitude: location.coords.latitude,
          longitude: location.coords.longitude,
          battery_level: batteryPercent,
          battery_status:
            batteryPercent !== null && batteryPercent <= 20 ? "LOW" : "NORMAL",
          updated_at: new Date().toISOString(),
        }

        console.log("🔋 battery level", batteryPercent)
        console.log("📍 location payload", locationPayload)

        const { error } = await supabase
          .from("lokasi_pendaki")
          .upsert(
            locationPayload,
            { onConflict: "guider_id,session_id" }
          )

        if (error) {
          console.error("❌ Supabase/API update error", error)
        } else {
          console.log("✅ Supabase/API update success")
        }
      } catch (err) {
        console.log("GUIDER LOCATION TRACKING ERROR:", err)
      }
    }

    const startGuiderTracking = async () => {
      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== "granted") { console.log("GUIDER LOCATION PERMISSION DENIED"); return }
      updateGuiderLocation()
      interval = setInterval(updateGuiderLocation, 10000)
    }

    startGuiderTracking()

    return () => {
      isMounted = false
      if (interval) clearInterval(interval)
    }
  }, [guiderId, sessionId])

  /* ================= LOAD ACTIVE HIKERS ================= */
  const loadActiveHikers = useCallback(async () => {
    if (!sessionId) return

    const { data, error } = await supabase
      .from("lokasi_pendaki")
      .select(`
        hiker_id,
        tracking_status,
        updated_at,
        hikers!lokasi_pendaki_hiker_id_fkey (
          id,
          name,
          email
        )
      `)
      .eq("session_id", sessionId)
      .eq("role", "HIKER")
      .eq("tracking_status", "ACTIVE")

    if (error) { console.log("LOAD HIKER ERROR:", error); return }

    const normalized: ActiveHiker[] = ((data ?? []) as ActiveHikerRaw[])
      .map((row) => {
        const hiker = Array.isArray(row.hikers) ? row.hikers[0] : row.hikers

        if (!hiker) return null

        return {
          hiker_id: row.hiker_id,
          hiker: { name: hiker.name, email: hiker.email ?? null },
        }
      })
      .filter((hiker): hiker is ActiveHiker => hiker !== null)

    setActiveHikers(normalized)
  }, [sessionId])

  /* ================= REALTIME + POLLING ================= */
  useEffect(() => {
    if (!sessionId) return

    loadActiveHikers()

    const channel = supabase
      .channel("realtime-lokasi-pendaki")
      .on("postgres_changes", { event: "*", schema: "public", table: "lokasi_pendaki", filter: `session_id=eq.${sessionId}` }, () => {
        loadActiveHikers()
      })
      .subscribe()

    const interval = setInterval(loadActiveHikers, 3000)

    return () => { supabase.removeChannel(channel); clearInterval(interval) }
  }, [loadActiveHikers, sessionId])

  /* ================= EMERGENCY ALERT LISTENER ================= */
  useEffect(() => {
    if (!sessionId) return

    let channel: ReturnType<typeof supabase.channel> | null = null

    const showEmergency = (raw: { id: number; emergency_type: string; hiker_id: number | null }) => {
      if (shownEmergencyIds.current.has(raw.id)) return
      const matched = activeHikersRef.current.find(h => h.hiker_id === raw.hiker_id)
      if (!matched) return
      shownEmergencyIds.current.add(raw.id)
      Vibration.vibrate([0, 500, 200, 500, 200, 500])
      setTimeout(() => {
        setEmergencyModal({
          visible: true,
          alert: { id: raw.id, emergency_type: raw.emergency_type, hiker_id: raw.hiker_id, hikerName: matched.hiker.name },
          message: '',
          sending: false,
          sent: false,
        })
      }, 300)
    }

    const setupChannel = () => {
      if (channel) supabase.removeChannel(channel)
      channel = supabase
        .channel(`guider-emergency-listener-${Date.now()}`)
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'emergency_alerts' }, (payload) => {
          const raw = payload.new as { id: number; emergency_type: string; hiker_id: number | null; status: string }
          if (raw.status === 'NEW') showEmergency(raw)
        })
        .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'emergency_alerts' }, (payload) => {
          const updated = payload.new as { id: number; status: string }
          if (updated.status === 'RESOLVED') {
            setEmergencyModal(prev => {
              if (prev.alert?.id === updated.id) return { visible: false, alert: null, message: '', sending: false, sent: false }
              return prev
            })
          }
        })
        .subscribe()
    }

    setupChannel()

    const appStateSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') setupChannel()
    })

    // Polling backup — catches missed events on iOS
    const pollInterval = setInterval(async () => {
      if (activeHikersRef.current.length === 0) return
      const hikerIds = activeHikersRef.current.map(h => h.hiker_id)
      const since = new Date(Date.now() - 120000).toISOString()
      const { data } = await supabase
        .from('emergency_alerts')
        .select('id, emergency_type, hiker_id, status')
        .in('hiker_id', hikerIds)
        .gte('created_at', since)

      for (const alert of data ?? []) {
        if (alert.status === 'NEW') {
          showEmergency(alert as { id: number; emergency_type: string; hiker_id: number | null })
        } else if (alert.status === 'RESOLVED') {
          setEmergencyModal(prev => {
            if (prev.alert?.id === alert.id) return { visible: false, alert: null, message: '', sending: false, sent: false }
            return prev
          })
        }
      }
    }, 10000)

    return () => {
      appStateSub.remove()
      clearInterval(pollInterval)
      if (channel) supabase.removeChannel(channel)
    }
  }, [sessionId])

  /* ================= SEND GUIDER RESPONSE ================= */
  const sendGuiderResponse = async () => {
    const { alert, message } = emergencyModal
    if (!alert || !message.trim() || !guider) return

    setEmergencyModal(prev => ({ ...prev, sending: true }))

    const { error } = await supabase.from('emergency_responses').insert({
      emergency_id: alert.id,
      sender: 'guider',
      sender_name: guider.name,
      message: message.trim(),
    })

    if (error) {
      console.error('SEND RESPONSE ERROR:', JSON.stringify(error))
      Alert.alert('Error', `Failed to send report: ${error.message}`)
      setEmergencyModal(prev => ({ ...prev, sending: false }))
      return
    }

    setEmergencyModal(prev => ({ ...prev, sending: false, sent: true, message: '' }))
  }

  /* ================= END HIKE ================= */
  const handleEndHike = () => {
    Alert.alert(
      "End Hike",
      "Are you sure you want to end this hiking session? All tracking will be stopped.",
      [
        { text: "Cancel", style: "cancel" },
        {
          text: "End Now",
          style: "destructive",
          onPress: async () => {
            setIsEndingHike(true)
            try {
              if (sessionId) {
                const { data, error } = await supabase
                  .from("lokasi_pendaki")
                  .update({
                    tracking_status: "OFFLINE",
                    stopped_at: new Date().toISOString(),
                  })
                  .eq("session_id", sessionId)
                  .eq("role", "GUIDER")
                  .select()

                console.log("END HIKE GUIDER:", { data, error })

                if (error) throw error
              }

              // Update qr_session status
              if (sessionId) {
                await supabase
                  .from("qr_sessions")
                  .update({ status: "Ended" })
                  .eq("id", sessionId)
              }

              Alert.alert("✅ Session Ended", "The hiking session has been successfully ended.", [
                { text: "OK", onPress: () => router.replace("/login-guider") }
              ])
            } catch (err) {
              console.log("END HIKE ERROR:", err)
              Alert.alert("Error", "Failed to end session. Try again.")
            } finally {
              setIsEndingHike(false)
            }
          }
        }
      ]
    )
  }

  /* ================= UI ================= */
  if (loading) {
    return (
      <SafeAreaView style={styles.loadingContainer} edges={['top', 'bottom']}>
        <View style={styles.loadingCard}>
          <ActivityIndicator size="large" color="#10B981" />
          <Text style={styles.loadingText}>Loading guider profile...</Text>
        </View>
      </SafeAreaView>
    )
  }

  if (!guider) return null

  return (
    <SafeAreaView style={styles.container} edges={['top', 'bottom']}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 120 + insets.bottom }}
      >

        {/* ── HEADER ── */}
        <View style={[styles.header, { paddingTop: insets.top + 12 }]}>
          <View style={styles.headerTop}>
            <View style={styles.headerBadge}>
              <Mountain size={14} color="#10B981" />
              <Text style={styles.headerBadgeText}>GUNUNG LEDANG</Text>
            </View>
            <View style={styles.liveBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.liveText}>LIVE</Text>
            </View>
          </View>
          <Text style={styles.headerTitle}>Guider Dashboard</Text>
        </View>

        {/* ── PROFILE CARD ── */}
        <View style={styles.profileCard}>
          <View style={styles.profileLeft}>
            {guider.photo_url ? (
              <Image source={{ uri: guider.photo_url }} style={styles.avatar} />
            ) : (
              <View style={styles.avatarPlaceholder}>
                <User size={32} color="#fff" />
              </View>
            )}
            <View style={styles.onlineDot} />
          </View>
          <View style={styles.profileInfo}>
            <Text style={styles.profileName}>{guider.name}</Text>
            <Text style={styles.profileRole}>MOUNTAIN GUIDER</Text>
            <View style={styles.profileBadge}>
              <Shield size={12} color="#10B981" />
              <Text style={styles.profileBadgeText}>Verified</Text>
            </View>
          </View>
        </View>

        {/* ── STATS ROW ── */}
        <View style={styles.statsRow}>
          <View style={styles.statCard}>
            <Users size={20} color="#10B981" />
            <Text style={styles.statValue}>{activeHikers.length}</Text>
            <Text style={styles.statLabel}>Hikers</Text>
          </View>
          <View style={[styles.statCard, styles.statCardMiddle]}>
            <Clock size={20} color="#6366f1" />
            <Text style={[styles.statValue, { color: '#6366f1' }]}>{formatElapsed(elapsedTime)}</Text>
            <Text style={styles.statLabel}>Active Time</Text>
          </View>
          <View style={styles.statCard}>
            <Navigation size={20} color="#f59e0b" />
            <Text style={[styles.statValue, { color: '#f59e0b', fontSize: 12 }]}>
              {currentLocation ? `${currentLocation.latitude.toFixed(4)}` : '---'}
            </Text>
            <Text style={styles.statLabel}>Location</Text>
          </View>
        </View>

        {/* ── LIVE LOCATION CARD ── */}
        <View style={styles.locationCard}>
          <View style={styles.locationHeader}>
            <View style={styles.locationHeaderLeft}>
              <MapPin size={16} color="#10B981" />
              <Text style={styles.locationTitle}>Current Location</Text>
            </View>
            {currentLocation && (
              <View style={styles.locationUpdated}>
                <View style={styles.locationDot} />
                <Text style={styles.locationUpdatedText}>Live</Text>
              </View>
            )}
          </View>

          {currentLocation ? (
            <View style={styles.locationContent}>
              <View style={styles.coordRow}>
                <View style={styles.coordBox}>
                  <Text style={styles.coordLabel}>LATITUDE</Text>
                  <Text style={styles.coordValue}>{currentLocation.latitude.toFixed(6)}</Text>
                </View>
                <View style={styles.coordDivider} />
                <View style={styles.coordBox}>
                  <Text style={styles.coordLabel}>LONGITUDE</Text>
                  <Text style={styles.coordValue}>{currentLocation.longitude.toFixed(6)}</Text>
                </View>
              </View>
              <Text style={styles.locationTime}>
                Updated: {new Date(currentLocation.updated_at).toLocaleTimeString('en-MY')}
              </Text>
            </View>
          ) : (
            <View style={styles.locationEmpty}>
              <ActivityIndicator size="small" color="#10B981" />
              <Text style={styles.locationEmptyText}>Getting location...</Text>
            </View>
          )}
        </View>

        {/* ── ACTIVE HIKERS ── */}
        <View style={styles.hikersCard}>
          <View style={styles.hikersHeader}>
            <View style={styles.hikersHeaderLeft}>
              <Users size={16} color="#6366f1" />
              <Text style={styles.hikersTitle}>Active Hikers</Text>
            </View>
            <View style={styles.hikersBadge}>
              <Text style={styles.hikersBadgeText}>{activeHikers.length}</Text>
            </View>
          </View>

          {activeHikers.length === 0 ? (
            <View style={styles.hikersEmpty}>
              <Text style={styles.hikersEmptyText}>No hikers have scanned the QR yet</Text>
            </View>
          ) : (
            activeHikers.map((h, index) => (
              <View key={h.hiker_id} style={[styles.hikerRow, index === activeHikers.length - 1 && { borderBottomWidth: 0 }]}>
                <View style={styles.hikerAvatar}>
                  <Text style={styles.hikerAvatarText}>{h.hiker.name.charAt(0).toUpperCase()}</Text>
                </View>
                <View style={styles.hikerInfo}>
                  <Text style={styles.hikerName}>{h.hiker.name}</Text>
                  <Text style={styles.hikerEmail}>{h.hiker.email || "No email"}</Text>
                </View>
                <View style={styles.hikerStatus}>
                  <View style={styles.hikerStatusDot} />
                  <Text style={styles.hikerStatusText}>Active</Text>
                </View>
              </View>
            ))
          )}
        </View>

        {/* ── QR BUTTON ── */}
        <TouchableOpacity style={styles.qrButton} onPress={() => setShowQR(true)}>
          <QrCode size={20} color="#fff" />
          <Text style={styles.qrButtonText}>Show Session QR Code</Text>
        </TouchableOpacity>

        {/* ── ACTIVE EMERGENCY REPORT BUTTON ── */}
        {emergencyModal.alert && !emergencyModal.visible && (
          <TouchableOpacity
            style={styles.emergencyReportButton}
            onPress={() => setEmergencyModal(prev => ({ ...prev, visible: true }))}
          >
            <AlertTriangle size={18} color="#ef4444" />
            <View style={styles.emergencyReportInfo}>
              <Text style={styles.emergencyReportTitle}>Active Emergency</Text>
              <Text style={styles.emergencyReportSub}>{emergencyModal.alert.hikerName} · Tap to send report</Text>
            </View>
            <View style={styles.emergencyReportDot} />
          </TouchableOpacity>
        )}

      </ScrollView>

      {/* ── END HIKE BUTTON — FIXED BOTTOM ── */}
      <View style={[styles.bottomBar, { paddingBottom: Math.max(insets.bottom + 16, 36) }]}>
        <TouchableOpacity
          style={[styles.endHikeButton, isEndingHike && styles.endHikeButtonDisabled]}
          onPress={handleEndHike}
          disabled={isEndingHike}
        >
          {isEndingHike ? (
            <ActivityIndicator size="small" color="#fff" />
          ) : (
            <>
              <AlertTriangle size={20} color="#fff" />
              <Text style={styles.endHikeText}>End Hike</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      {/* ── EMERGENCY MODAL ── */}
      <Modal visible={emergencyModal.visible} transparent animationType="slide" presentationStyle="overFullScreen">
        <View style={styles.emergencyOverlay}>
          <View style={styles.emergencyCard}>
            <View style={styles.emergencyHeader}>
              <AlertTriangle size={28} color="#ef4444" />
              <Text style={styles.emergencyTitle}>EMERGENCY DETECTED!</Text>
            </View>

            <View style={styles.emergencyInfo}>
              <View style={styles.emergencyRow}>
                <Text style={styles.emergencyLabel}>Type</Text>
                <Text style={styles.emergencyValue}>{emergencyModal.alert?.emergency_type?.toUpperCase() ?? '---'}</Text>
              </View>
              <View style={styles.emergencyRow}>
                <Text style={styles.emergencyLabel}>Hiker</Text>
                <Text style={styles.emergencyValue}>{emergencyModal.alert?.hikerName ?? '---'}</Text>
              </View>
            </View>

            {emergencyModal.sent && (
              <View style={styles.emergencySentBox}>
                <Text style={styles.emergencySentText}>✅ Report sent to admin.</Text>
              </View>
            )}

            <Text style={styles.emergencyPrompt}>
              {emergencyModal.sent ? 'Send additional report:' : 'Send latest report to admin:'}
            </Text>

            <TextInput
              style={styles.emergencyInput}
              placeholder="Example: I'm heading to the hiker's location..."
              placeholderTextColor="rgba(255,255,255,0.3)"
              multiline
              numberOfLines={4}
              value={emergencyModal.message}
              onChangeText={(text) => setEmergencyModal(prev => ({ ...prev, message: text }))}
              editable={!emergencyModal.sending}
            />

            <View style={styles.emergencyActions}>
              <TouchableOpacity
                style={[
                  styles.emergencySendBtn,
                  (!emergencyModal.message.trim() || emergencyModal.sending) && styles.emergencyBtnDisabled,
                ]}
                onPress={sendGuiderResponse}
                disabled={!emergencyModal.message.trim() || emergencyModal.sending}
              >
                {emergencyModal.sending
                  ? <ActivityIndicator size="small" color="#fff" />
                  : <Text style={styles.emergencyBtnText}>Send Report</Text>
                }
              </TouchableOpacity>
              <TouchableOpacity
                style={styles.emergencyDismissBtn}
                onPress={() => setEmergencyModal(prev => ({ ...prev, visible: false }))}
              >
                <Text style={styles.emergencyDismissText}>Close</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>

      {/* ── QR MODAL ── */}
      <Modal visible={showQR} transparent animationType="slide">
        <View style={styles.modalContainer}>
          <View style={[styles.modalContent, { paddingBottom: Math.max(insets.bottom + 24, 24) }]}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Session QR Code</Text>
              <TouchableOpacity onPress={() => setShowQR(false)} style={styles.modalClose}>
                <X size={20} color="#6B7280" />
              </TouchableOpacity>
            </View>

            <View style={styles.qrBox}>
              {sessionQR ? (
                <QRCode
                  key={`${sessionQRType ?? "qr"}-${sessionQR}`}
                  value={sessionQR}
                  size={200}
                />
              ) : (
                <View style={styles.noQRBox}>
                  <QrCode size={40} color="#D1D5DB" />
                  <Text style={styles.noQRText}>QR not generated by admin yet</Text>
                </View>
              )}
            </View>

            <View style={styles.modalHikers}>
              <Text style={styles.modalHikersTitle}>Hikers In Session</Text>
              {activeHikers.length === 0 ? (
                <Text style={styles.modalHikersEmpty}>No hikers yet</Text>
              ) : (
                activeHikers.map(h => (
                  <View key={h.hiker_id} style={styles.modalHikerRow}>
                    <View style={styles.modalHikerDot} />
                    <View style={styles.modalHikerInfo}>
                      <Text style={styles.modalHikerName}>{h.hiker.name}</Text>
                      <Text style={styles.modalHikerEmail}>{h.hiker.email || "No email"}</Text>
                    </View>
                  </View>
                ))
              )}
            </View>

            <TouchableOpacity style={styles.closeButton} onPress={() => setShowQR(false)}>
              <Text style={styles.closeText}>Close</Text>
            </TouchableOpacity>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  )
}

/* ================= STYLES ================= */
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: '#0a0f0d' },

  // Loading
  loadingContainer: { flex: 1, backgroundColor: '#0a0f0d', justifyContent: 'center', alignItems: 'center' },
  loadingCard: { alignItems: 'center', gap: 12 },
  loadingText: { color: 'rgba(255,255,255,0.5)', fontSize: 14 },

  // Header
  header: { paddingHorizontal: 20, paddingBottom: 20 },
  headerTop: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 },
  headerBadge: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: 'rgba(16,185,129,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(16,185,129,0.2)' },
  headerBadgeText: { color: '#10B981', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  liveBadge: { flexDirection: 'row', alignItems: 'center', gap: 5, backgroundColor: 'rgba(239,68,68,0.1)', paddingHorizontal: 10, paddingVertical: 4, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(239,68,68,0.3)' },
  liveDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#ef4444' },
  liveText: { color: '#ef4444', fontSize: 10, fontWeight: '700', letterSpacing: 1 },
  headerTitle: { fontSize: 28, fontWeight: '800', color: '#fff' },

  // Profile
  profileCard: { flexDirection: 'row', alignItems: 'center', gap: 16, backgroundColor: 'rgba(255,255,255,0.04)', marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 20, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  profileLeft: { position: 'relative' },
  avatar: { width: 72, height: 72, borderRadius: 36, borderWidth: 2, borderColor: '#10B981' },
  avatarPlaceholder: { width: 72, height: 72, borderRadius: 36, backgroundColor: '#10B981', justifyContent: 'center', alignItems: 'center' },
  onlineDot: { position: 'absolute', bottom: 2, right: 2, width: 14, height: 14, borderRadius: 7, backgroundColor: '#10B981', borderWidth: 2, borderColor: '#0a0f0d' },
  profileInfo: { flex: 1 },
  profileName: { fontSize: 20, fontWeight: '800', color: '#fff' },
  profileRole: { fontSize: 11, color: 'rgba(255,255,255,0.4)', letterSpacing: 1, marginTop: 2 },
  profileBadge: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6, backgroundColor: 'rgba(16,185,129,0.1)', paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, alignSelf: 'flex-start' },
  profileBadgeText: { color: '#10B981', fontSize: 11, fontWeight: '600' },

  // Stats
  statsRow: { flexDirection: 'row', marginHorizontal: 20, marginBottom: 16, gap: 10 },
  statCard: { flex: 1, backgroundColor: 'rgba(255,255,255,0.04)', borderRadius: 16, padding: 14, alignItems: 'center', gap: 4, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  statCardMiddle: { backgroundColor: 'rgba(99,102,241,0.08)', borderColor: 'rgba(99,102,241,0.2)' },
  statValue: { fontSize: 18, fontWeight: '800', color: '#10B981' },
  statLabel: { fontSize: 10, color: 'rgba(255,255,255,0.4)', letterSpacing: 0.5 },

  // Location
  locationCard: { backgroundColor: 'rgba(255,255,255,0.04)', marginHorizontal: 20, marginBottom: 16, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  locationHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  locationHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  locationTitle: { fontSize: 14, fontWeight: '700', color: '#fff' },
  locationUpdated: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  locationDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  locationUpdatedText: { fontSize: 11, color: '#10B981', fontWeight: '600' },
  locationContent: {},
  coordRow: { flexDirection: 'row', alignItems: 'center', backgroundColor: 'rgba(0,0,0,0.3)', borderRadius: 12, padding: 12, marginBottom: 8 },
  coordBox: { flex: 1, alignItems: 'center' },
  coordDivider: { width: 1, height: 30, backgroundColor: 'rgba(255,255,255,0.1)' },
  coordLabel: { fontSize: 9, color: 'rgba(255,255,255,0.3)', letterSpacing: 1.5, marginBottom: 4 },
  coordValue: { fontSize: 16, fontWeight: '700', color: '#10B981', fontVariant: ['tabular-nums'] },
  locationTime: { fontSize: 11, color: 'rgba(255,255,255,0.3)', textAlign: 'center' },
  locationEmpty: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  locationEmptyText: { color: 'rgba(255,255,255,0.4)', fontSize: 13 },

  // Hikers
  hikersCard: { backgroundColor: 'rgba(255,255,255,0.04)', marginHorizontal: 20, marginBottom: 16, borderRadius: 20, padding: 16, borderWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  hikersHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  hikersHeaderLeft: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  hikersTitle: { fontSize: 14, fontWeight: '700', color: '#fff' },
  hikersBadge: { backgroundColor: 'rgba(99,102,241,0.2)', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10 },
  hikersBadgeText: { color: '#6366f1', fontSize: 12, fontWeight: '700' },
  hikersEmpty: { paddingVertical: 16, alignItems: 'center' },
  hikersEmptyText: { color: 'rgba(255,255,255,0.3)', fontSize: 13 },
  hikerRow: { flexDirection: 'row', alignItems: 'center', paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: 'rgba(255,255,255,0.05)' },
  hikerAvatar: { width: 34, height: 34, borderRadius: 17, backgroundColor: 'rgba(99,102,241,0.2)', justifyContent: 'center', alignItems: 'center', marginRight: 12 },
  hikerAvatarText: { color: '#6366f1', fontWeight: '700', fontSize: 14 },
  hikerInfo: { flex: 1 },
  hikerName: { color: '#fff', fontSize: 14, fontWeight: '600' },
  hikerEmail: { color: 'rgba(255,255,255,0.42)', fontSize: 11, marginTop: 2 },
  hikerStatus: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  hikerStatusDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  hikerStatusText: { color: '#10B981', fontSize: 11, fontWeight: '600' },

  // Active Emergency Report Button
  emergencyReportButton: { flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: 'rgba(239,68,68,0.1)', marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 16, borderWidth: 1, borderColor: 'rgba(239,68,68,0.35)' },
  emergencyReportInfo: { flex: 1 },
  emergencyReportTitle: { color: '#ef4444', fontSize: 13, fontWeight: '700' },
  emergencyReportSub: { color: 'rgba(255,255,255,0.5)', fontSize: 11, marginTop: 2 },
  emergencyReportDot: { width: 8, height: 8, borderRadius: 4, backgroundColor: '#ef4444' },

  // QR Button
  qrButton: { flexDirection: 'row', gap: 10, backgroundColor: 'rgba(16,185,129,0.15)', marginHorizontal: 20, marginBottom: 16, padding: 16, borderRadius: 16, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: 'rgba(16,185,129,0.3)' },
  qrButtonText: { fontSize: 15, fontWeight: '700', color: '#10B981' },

  // Bottom Bar
  bottomBar: { position: 'absolute', bottom: 0, left: 0, right: 0, padding: 20, paddingBottom: 36, backgroundColor: 'rgba(10,15,13,0.95)', borderTopWidth: 1, borderTopColor: 'rgba(255,255,255,0.06)' },
  endHikeButton: { backgroundColor: '#ef4444', borderRadius: 16, padding: 16, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 10 },
  endHikeButtonDisabled: { backgroundColor: 'rgba(239,68,68,0.5)' },
  endHikeText: { color: '#fff', fontSize: 16, fontWeight: '800' },

  // Emergency Modal
  emergencyOverlay: { flex: 1, backgroundColor: 'rgba(0,0,0,0.88)', justifyContent: 'center', alignItems: 'center', padding: 20 },
  emergencyCard: { backgroundColor: '#1a0808', borderRadius: 24, padding: 24, width: '100%', borderWidth: 1, borderColor: 'rgba(239,68,68,0.4)' },
  emergencyHeader: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 20 },
  emergencyTitle: { fontSize: 18, fontWeight: '800', color: '#ef4444', letterSpacing: 0.5 },
  emergencyInfo: { backgroundColor: 'rgba(239,68,68,0.08)', borderRadius: 14, padding: 14, marginBottom: 16, gap: 10 },
  emergencyRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  emergencyLabel: { fontSize: 12, color: 'rgba(255,255,255,0.4)', letterSpacing: 0.5 },
  emergencyValue: { fontSize: 14, fontWeight: '700', color: '#fff' },
  emergencyPrompt: { fontSize: 13, color: 'rgba(255,255,255,0.6)', marginBottom: 10 },
  emergencyInput: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 14, color: '#fff', fontSize: 14, minHeight: 100, textAlignVertical: 'top', borderWidth: 1, borderColor: 'rgba(255,255,255,0.1)', marginBottom: 16 },
  emergencyActions: { gap: 10 },
  emergencySendBtn: { backgroundColor: '#ef4444', borderRadius: 14, padding: 14, alignItems: 'center' },
  emergencyBtnDisabled: { backgroundColor: 'rgba(239,68,68,0.35)' },
  emergencyBtnText: { color: '#fff', fontWeight: '800', fontSize: 15 },
  emergencyDismissBtn: { backgroundColor: 'rgba(255,255,255,0.06)', borderRadius: 14, padding: 14, alignItems: 'center' },
  emergencyDismissText: { color: 'rgba(255,255,255,0.5)', fontWeight: '600', fontSize: 15 },
  emergencySentBox: { backgroundColor: 'rgba(16,185,129,0.1)', borderRadius: 10, padding: 10, marginBottom: 12, borderWidth: 1, borderColor: 'rgba(16,185,129,0.25)' },
  emergencySentText: { color: '#10B981', fontSize: 13, fontWeight: '600', textAlign: 'center' },

  // Modal
  modalContainer: { flex: 1, backgroundColor: 'rgba(0,0,0,0.7)', justifyContent: 'flex-end' },
  modalContent: { backgroundColor: '#111817', padding: 24, borderTopLeftRadius: 30, borderTopRightRadius: 30, alignItems: 'center', borderTopWidth: 1, borderColor: 'rgba(255,255,255,0.08)' },
  modalHeader: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', width: '100%', marginBottom: 20 },
  modalTitle: { fontSize: 18, fontWeight: '800', color: '#fff' },
  modalClose: { backgroundColor: 'rgba(255,255,255,0.08)', padding: 8, borderRadius: 10 },
  qrBox: { width: 240, height: 240, backgroundColor: '#fff', justifyContent: 'center', alignItems: 'center', borderRadius: 20, marginBottom: 20 },
  noQRBox: { alignItems: 'center', gap: 12 },
  noQRText: { color: '#9CA3AF', textAlign: 'center', fontSize: 13 },
  modalHikers: { width: '100%', marginBottom: 20 },
  modalHikersTitle: { fontSize: 14, fontWeight: '700', color: '#fff', marginBottom: 10 },
  modalHikersEmpty: { color: 'rgba(255,255,255,0.3)', fontSize: 13 },
  modalHikerRow: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 6 },
  modalHikerDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#10B981' },
  modalHikerInfo: { flex: 1 },
  modalHikerName: { color: 'rgba(255,255,255,0.8)', fontSize: 14 },
  modalHikerEmail: { color: 'rgba(255,255,255,0.35)', fontSize: 11, marginTop: 2 },
  closeButton: { backgroundColor: '#10B981', padding: 14, borderRadius: 14, width: '100%', alignItems: 'center' },
  closeText: { color: '#fff', fontWeight: '700', fontSize: 15 },
})
