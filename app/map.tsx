import AsyncStorage from '@react-native-async-storage/async-storage'
import * as Battery from 'expo-battery'
import * as Location from 'expo-location'
import { StatusBar } from 'expo-status-bar'
import React, { useEffect, useRef, useState } from 'react'
import {
  StyleSheet,
  Text,
  View,
  Pressable,
  Alert,
  ScrollView,
  useWindowDimensions,
  Animated,
  Easing,
} from 'react-native'
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context'
import MapView, { Marker } from 'react-native-maps'
import { useRouter } from 'expo-router'
import { supabase } from '@/utils/supabase'
import Icon from 'react-native-vector-icons/MaterialIcons'

type Checkpoint = {
  id: number
  name: string
  latitude: number
  longitude: number
  radius_m: number
  order_no: number
  active: boolean
}

type EmergencyAlertRow = {
  id?: number | null
  hiker_id?: number | null
  session_id?: string | null
  status?: string | null
}

export default function MapScreen() {
  const router = useRouter()
  const { height } = useWindowDimensions()
  const insets = useSafeAreaInsets()
  const [location, setLocation] = useState<Location.LocationObjectCoords | null>(null)
  const [sendingSOS, setSendingSOS] = useState(false)
  const [trackingActive, setTrackingActive] = useState(true)
  const [hikerId, setHikerId] = useState<number | null>(null)
  const [activeSessionId, setActiveSessionId] = useState<string | null>(null)
  const [checkpoints, setCheckpoints] = useState<Checkpoint[]>([])
  const [loadingCheckpoints, setLoadingCheckpoints] = useState(true)
  const [checkpointError, setCheckpointError] = useState<string | null>(null)
  const [emergencyStatus, setEmergencyStatus] = useState<string | null>(null)

  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)
  const hikerIdRef = useRef<number | null>(null)
  const sessionIdRef = useRef<string | null>(null)
  const isMountedRef = useRef(true)
  const recordedCheckpointIdsRef = useRef<Set<number>>(new Set())
  const activeEmergencyAlertIdRef = useRef<number | null>(null)
  const emergencyCardAnim = useRef(new Animated.Value(0)).current

  const syncEmergencyState = (alert: EmergencyAlertRow) => {
    const nextStatus = alert.status ?? null

    if (typeof alert.id === 'number') {
      activeEmergencyAlertIdRef.current = alert.id
    }

    setEmergencyStatus(nextStatus)
  }

  useEffect(() => {
    const startTracking = async () => {
      const storedHikerId = await AsyncStorage.getItem('hiker_id')
      if (!storedHikerId) return
      const parsedHikerId = Number(storedHikerId)
      hikerIdRef.current = parsedHikerId
      setHikerId(parsedHikerId)

      const storedSessionId = await AsyncStorage.getItem('session_id')
      if (storedSessionId) {
        sessionIdRef.current = storedSessionId
        setActiveSessionId(storedSessionId)
      }

      const { status } = await Location.requestForegroundPermissionsAsync()
      if (status !== 'granted') {
        Alert.alert(
          'Kebenaran Lokasi Diperlukan',
          'Aplikasi memerlukan akses lokasi untuk keselamatan.'
        )
        return
      }

      const current = await Location.getCurrentPositionAsync({
        accuracy: Location.Accuracy.Balanced,
      })
      if (isMountedRef.current) setLocation(current.coords)

      intervalRef.current = setInterval(async () => {
        try {
          if (!hikerIdRef.current) return

          const pos = await Location.getCurrentPositionAsync({
            accuracy: Location.Accuracy.Balanced,
          })

          const coords = pos.coords
          if (isMountedRef.current) setLocation(coords)

          const battery = await Battery.getBatteryLevelAsync()
          const batteryPercent = battery >= 0 ? Math.floor(battery * 100) : null
          const locationPayload = {
            hiker_id: hikerIdRef.current,
            session_id: sessionIdRef.current,
            latitude: coords.latitude,
            longitude: coords.longitude,
            battery_level: batteryPercent,
            battery_status:
              batteryPercent !== null && batteryPercent <= 20 ? 'LOW' : 'NORMAL',
            updated_at: new Date().toISOString(),
          }

          console.log('🔋 battery level', batteryPercent)
          console.log('📍 location payload', locationPayload)

          const { error } = await supabase
            .from('lokasi_pendaki')
            .upsert(
              locationPayload,
              { onConflict: 'hiker_id' }
            )

          if (error) {
            console.error('❌ Supabase/API update error', error)
          } else {
            console.log('✅ Supabase/API update success')
          }
        } catch (err) {
          console.error('❌ LOCATION TRACKING ERROR:', err)
        }
      }, 10000)

      setTrackingActive(true)
    }

    startTracking()

    return () => {
      isMountedRef.current = false
      if (intervalRef.current) clearInterval(intervalRef.current)
      setTrackingActive(false)
    }
  }, [])

  useEffect(() => {
    const fetchCheckpoints = async () => {
      try {
        setLoadingCheckpoints(true)
        setCheckpointError(null)

        const { data, error } = await supabase
          .from('checkpoints')
          .select('id, name, latitude, longitude, radius_m, order_no, active')
          .eq('active', true)
          .order('order_no', { ascending: true })

        if (error) {
          setCheckpointError('Gagal memuat checkpoint')
          setCheckpoints([])
          console.error('Checkpoint fetch error:', error)
          return
        }

        const validCheckpoints = (data || []).filter(
          (cp) =>
            typeof cp.latitude === 'number' &&
            typeof cp.longitude === 'number' &&
            typeof cp.radius_m === 'number'
        ) as Checkpoint[]

        setCheckpoints(validCheckpoints)
      } catch (err) {
        setCheckpointError('Gagal memuat checkpoint')
        setCheckpoints([])
        console.error('Checkpoint fetch failed:', err)
      } finally {
        setLoadingCheckpoints(false)
      }
    }

    fetchCheckpoints()
  }, [])

  useEffect(() => {
    if (!hikerId) return

    let isCancelled = false

    const loadLatestEmergencyAlert = async () => {
      let query = supabase
        .from('emergency_alerts')
        .select('id, hiker_id, session_id, status')
        .eq('hiker_id', hikerId)

      if (activeSessionId) {
        query = query.eq('session_id', activeSessionId)
      }

      const { data, error } = await query.order('id', { ascending: false }).limit(1)

      if (isCancelled) return

      if (error) {
        console.error('Emergency alert preload error:', error)
        return
      }

      const latestAlert = data?.[0] as EmergencyAlertRow | undefined

      if (!latestAlert) {
        activeEmergencyAlertIdRef.current = null
        setEmergencyStatus(null)
        return
      }

      syncEmergencyState(latestAlert)
    }

    loadLatestEmergencyAlert()

    return () => {
      isCancelled = true
    }
  }, [hikerId, activeSessionId])

  useEffect(() => {
    if (!hikerId) return

    const channel = supabase
      .channel(`emergency-alert-status-${hikerId}`)
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'emergency_alerts',
          filter: `hiker_id=eq.${hikerId}`,
        },
        (payload) => {
          const updatedAlert = payload.new as EmergencyAlertRow

          if (activeSessionId && updatedAlert.session_id && updatedAlert.session_id !== activeSessionId) {
            return
          }

          syncEmergencyState(updatedAlert)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [hikerId, activeSessionId])

  const sendEmergency = async () => {
    if (!location || !hikerIdRef.current) return

    Alert.alert(
      '🚨 Emergency SOS',
      'Hantar isyarat kecemasan?',
      [
        { text: 'Batal', style: 'cancel' },
        {
          text: 'HANTAR',
          style: 'destructive',
          onPress: async () => {
            try {
              setSendingSOS(true)

              const { error } = await supabase
                .from('emergency_alerts')
                .insert({
                  hiker_id: hikerIdRef.current,
                  session_id: sessionIdRef.current,
                  latitude: location.latitude,
                  longitude: location.longitude,
                  emergency_type: 'SOS',
                  status: 'NEW',
                })

              if (error) {
                Alert.alert('Gagal', 'Emergency tidak berjaya dihantar')
              } else {
                activeEmergencyAlertIdRef.current = null
                setEmergencyStatus('NEW')
                Alert.alert('Berjaya', 'Emergency SOS telah dihantar')
              }
            } finally {
              setSendingSOS(false)
            }
          },
        },
      ]
    )
  }

  const getDistance = (lat1: number, lon1: number, lat2: number, lon2: number) => {
    const R = 6371
    const dLat = ((lat2 - lat1) * Math.PI) / 180
    const dLon = ((lon2 - lon1) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((lat1 * Math.PI) / 180) *
        Math.cos((lat2 * Math.PI) / 180) *
        Math.sin(dLon / 2) ** 2
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
    return R * c
  }

  /* ─── LOADING STATE ─── */
  useEffect(() => {
    if (!location || checkpoints.length === 0 || !hikerIdRef.current) return

    checkpoints.forEach((cp) => {
      const meters = Math.round(
        getDistance(location.latitude, location.longitude, cp.latitude, cp.longitude) * 1000
      )
      const isReached = meters <= cp.radius_m

      if (!isReached || recordedCheckpointIdsRef.current.has(cp.id)) return

      recordedCheckpointIdsRef.current.add(cp.id)

      const saveProgress = async () => {
        const payload = {
          hiker_id: hikerIdRef.current,
          session_id: sessionIdRef.current,
          checkpoint_id: cp.id,
          checkpoint_name: cp.name,
          distance_m: meters,
          reached_at: new Date().toISOString(),
          updated_at: new Date().toISOString(),
        }

        const { error } = await supabase
          .from('hiker_checkpoint_progress')
          .upsert(payload, { onConflict: 'hiker_id,checkpoint_id' })

        if (error) {
          recordedCheckpointIdsRef.current.delete(cp.id)

          if (error.code === '42P01' || error.code === 'PGRST205') {
            return
          }

          console.warn('Checkpoint progress save skipped:', error)
        }
      }

      saveProgress()
    })
  }, [location, checkpoints])

  const checkpointStatuses = location
    ? checkpoints.map((cp) => {
        const distance = getDistance(
          location.latitude,
          location.longitude,
          cp.latitude,
          cp.longitude
        )
        const meters = Math.round(distance * 1000)
        const isReached = meters <= cp.radius_m

        return { cp, meters, isReached }
      })
    : []

  const nextCheckpoint = checkpointStatuses.find(({ isReached }) => !isReached)
  const mapHeight = Math.max(280, Math.min(height * 0.42, 420))
  const hasEmergencyStatus = emergencyStatus === 'NEW' || emergencyStatus === 'ACKNOWLEDGED'
  const emergencyStatusCardStyle =
    emergencyStatus === 'ACKNOWLEDGED'
      ? styles.rescueStatusCardAcknowledged
      : styles.rescueStatusCardPending
  const emergencyStatusIconColor = emergencyStatus === 'ACKNOWLEDGED' ? C.lime : '#f97316'
  const emergencyStatusIconName =
    emergencyStatus === 'ACKNOWLEDGED' ? 'verified-user' : 'support-agent'

  useEffect(() => {
    if (!hasEmergencyStatus) {
      Animated.timing(emergencyCardAnim, {
        toValue: 0,
        duration: 180,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }).start()
      return
    }

    emergencyCardAnim.setValue(0)
    Animated.timing(emergencyCardAnim, {
      toValue: 1,
      duration: 260,
      easing: Easing.out(Easing.cubic),
      useNativeDriver: true,
    }).start()
  }, [emergencyCardAnim, hasEmergencyStatus, emergencyStatus])

  const emergencyCardAnimatedStyle = {
    opacity: emergencyCardAnim,
    transform: [
      {
        translateY: emergencyCardAnim.interpolate({
          inputRange: [0, 1],
          outputRange: [-12, 0],
        }),
      },
    ],
  }

  if (!location) {
    return (
      <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
        <StatusBar style="light" backgroundColor={C.bg} />
        <View style={[styles.loadingContainer, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
          <View style={styles.loadingIconRing}>
            <Icon name="location-searching" size={42} color={C.lime} />
          </View>
          <Text style={styles.loadingTitle}>Mencari Lokasi</Text>
          <Text style={styles.loadingSubtitle}>Memulakan sesi pendakian…</Text>
          <View style={styles.loadingDots}>
            <View style={[styles.dot, { opacity: 1 }]} />
            <View style={[styles.dot, { opacity: 0.6 }]} />
            <View style={[styles.dot, { opacity: 0.3 }]} />
          </View>
        </View>
      </SafeAreaView>
    )
  }

  /* ─── MAIN UI ─── */
  return (
    <SafeAreaView style={styles.safeArea} edges={['top', 'bottom']}>
      <StatusBar style="light" backgroundColor={C.bg} />

      {/* ── TOP HEADER BAR ── */}
      <View style={[styles.topBar, { paddingTop: insets.top + 12 }]}>
        <View style={styles.topBarLeft}>
          <View style={styles.topBarIconWrap}>
            <Icon name="terrain" size={20} color={C.lime} />
          </View>
          <View>
            <Text style={styles.topBarTitle}>Gunung Ledang</Text>
            <Text style={styles.topBarSub}>Sesi Aktif</Text>
          </View>
        </View>

        <View style={[styles.livePill, !trackingActive && styles.livePillOff]}>
          <View style={[styles.liveDot, !trackingActive && styles.liveDotOff]} />
          <Text style={styles.liveText}>{trackingActive ? 'LIVE' : 'OFFLINE'}</Text>
        </View>
      </View>

      {/* ── MAP ── */}
      <View style={[styles.mapWrapper, { height: mapHeight }]}>
        <MapView
          style={[styles.map, { height: mapHeight }]}
          region={{
            latitude: location.latitude,
            longitude: location.longitude,
            latitudeDelta: 0.01,
            longitudeDelta: 0.01,
          }}
          customMapStyle={customMapStyle}
        >
          {/* Hiker marker */}
          <Marker
            coordinate={{ latitude: location.latitude, longitude: location.longitude }}
            title="Lokasi Anda"
            description="Sedang mendaki"
          >
            <View style={styles.userMarker}>
              <View style={styles.userMarkerInner}>
                <Icon name="person" size={16} color="#fff" />
              </View>
              <View style={styles.pulseCircle} />
            </View>
          </Marker>

          {/* Checkpoint markers */}
          {checkpoints.map((cp, index) => (
            <Marker
              key={cp.id}
              coordinate={{ latitude: cp.latitude, longitude: cp.longitude }}
              title={cp.name}
              description="Checkpoint"
            >
              <View style={styles.checkpointMarker}>
                <Icon name="place" size={20} color={C.lime} />
                <Text style={styles.checkpointNumber}>{index + 1}</Text>
              </View>
            </Marker>
          ))}
        </MapView>

        {/* Coords pill — top-left overlay */}
        <View style={styles.coordPill}>
          <Icon name="my-location" size={14} color={C.lime} />
          <Text style={styles.coordText}>
            {location.latitude.toFixed(5)}, {location.longitude.toFixed(5)}
          </Text>
        </View>

        {/* SOS — bottom-right overlay */}
        <Pressable
          onPress={sendEmergency}
          disabled={sendingSOS}
          style={({ pressed }) => [
            styles.sosBtn,
            sendingSOS && styles.sosBtnActive,
            pressed && { transform: [{ scale: 0.95 }] },
          ]}
        >
          <Icon name="emergency" size={26} color="#fff" />
          <Text style={styles.sosLabel}>{sendingSOS ? '…' : 'SOS'}</Text>
        </Pressable>

      </View>

      {/* ── BOTTOM SHEET ── */}
      <View style={[styles.sheet, { paddingBottom: Math.max(insets.bottom + 16, 20) }]}>
        {/* Sheet handle */}
        <View style={styles.sheetHandle} />

        {hasEmergencyStatus && (
          <Animated.View
            style={[styles.rescueStatusCard, emergencyStatusCardStyle, emergencyCardAnimatedStyle]}
          >
            <View
              style={[
                styles.rescueStatusIconWrap,
                emergencyStatus === 'ACKNOWLEDGED' && styles.rescueStatusIconWrapAcknowledged,
              ]}
            >
              <Icon name={emergencyStatusIconName} size={18} color={emergencyStatusIconColor} />
            </View>
            <View style={styles.rescueStatusContent}>
              <Text style={styles.rescueStatusEyebrow}>Emergency Response</Text>
              <Text style={styles.rescueStatusTitle}>
                {emergencyStatus === 'ACKNOWLEDGED'
                  ? 'Emergency acknowledged'
                  : 'Waiting for admin response...'}
              </Text>
              {emergencyStatus === 'ACKNOWLEDGED' ? (
                <>
                  <Text style={styles.rescueStatusBody}>
                    Your emergency alert has been acknowledged by admin.
                  </Text>
                  <Text style={styles.rescueStatusBody}>
                    Please remain calm and wait for assistance.
                  </Text>
                </>
              ) : null}
            </View>
          </Animated.View>
        )}

        {/* Section header */}
        <View style={styles.sheetHeader}>
          <Icon name="flag" size={18} color={C.lime} />
          <Text style={styles.sheetHeaderText}>Checkpoint Seterusnya</Text>
          <Text style={styles.sheetCount}>
            {loadingCheckpoints ? 'Memuat...' : `${checkpoints.length} stesen`}
          </Text>
        </View>

        {/* Checkpoint cards — horizontal scroll */}
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.cpScroll}
        >
          {checkpointError && (
            <View style={styles.cpCard}>
              <Text style={styles.cpName}>{checkpointError}</Text>
            </View>
          )}

          {!checkpointError && !loadingCheckpoints && checkpointStatuses.length === 0 && (
            <View style={styles.cpCard}>
              <Text style={styles.cpName}>Tiada checkpoint aktif</Text>
            </View>
          )}

          {!checkpointError && checkpointStatuses.map(({ cp, meters, isReached }, index) => {
            const isNext = nextCheckpoint?.cp.id === cp.id

            return (
              <View key={cp.id} style={[styles.cpCard, (isReached || isNext) && styles.cpCardNear]}>
                <View style={[styles.cpBadge, (isReached || isNext) && styles.cpBadgeNear]}>
                  <Text style={styles.cpBadgeText}>{index + 1}</Text>
                </View>
                <Text style={styles.cpName} numberOfLines={2}>{cp.name}</Text>
                <View style={styles.cpDistRow}>
                  <Icon name="directions-walk" size={13} color={(isReached || isNext) ? C.lime : C.muted} />
                  <Text style={[styles.cpDist, (isReached || isNext) && styles.cpDistNear]}>
                    {isReached
                      ? 'Checkpoint reached'
                      : meters >= 1000
                        ? `${(meters / 1000).toFixed(1)} km`
                        : `${meters.toLocaleString()} m`}
                  </Text>
                </View>
                {isNext && !isReached && (
                  <View style={styles.nearTag}>
                    <Text style={styles.nearTagText}>Seterusnya</Text>
                  </View>
                )}
                {isReached && (
                  <View style={styles.nearTag}>
                    <Text style={styles.nearTagText}>Reached</Text>
                  </View>
                )}
              </View>
            )
          })}
        </ScrollView>

        {/* Finish button */}
        <Pressable
          style={({ pressed }) => [
            styles.finishBtn,
            pressed && { opacity: 0.88, transform: [{ scale: 0.98 }] },
          ]}
          onPress={() => {
            Alert.alert(
              'Tamatkan Pendakian',
              'Adakah anda pasti ingin menamatkan pendakian?',
              [
                { text: 'Batal', style: 'cancel' },
                {
                  text: 'Teruskan',
                  style: 'destructive',
                  onPress: () => {
                    router.push('/checkout-scan')
                  },
                },
              ]
            )
          }}
        >
          <Icon name="flag" size={20} color="#0f1f0d" />
          <Text style={styles.finishText}>TAMAT PENDAKIAN</Text>
        </Pressable>
      </View>
    </SafeAreaView>
  )
}

/* ─────────────── PALETTE ─────────────── */
const C = {
  bg: '#0e1a0e',        // deep forest night
  surface: '#162316',   // card surface
  border: '#253a25',    // subtle green border
  lime: '#a3e635',      // vivid trail-lime accent
  limeDeep: '#65a30d',
  red: '#ef4444',
  redDeep: '#b91c1c',
  text: '#e8f5e8',      // near-white, slightly green tint
  muted: '#6b8f6b',
  white: '#ffffff',
}

/* ─────────────── STYLES ─────────────── */
const styles = StyleSheet.create({

  safeArea: {
    flex: 1,
    backgroundColor: C.bg,
  },

  /* ─ Loading ─ */
  loadingContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: C.bg,
    gap: 12,
  },
  loadingIconRing: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    borderColor: C.lime,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 8,
    backgroundColor: 'rgba(163,230,53,0.07)',
  },
  loadingTitle: {
    fontSize: 22,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.3,
  },
  loadingSubtitle: {
    fontSize: 14,
    color: C.muted,
  },
  loadingDots: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  dot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: C.lime,
  },

  /* ─ Top bar ─ */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    paddingHorizontal: 18,
    paddingVertical: 12,
    gap: 12,
    backgroundColor: C.bg,
    borderBottomWidth: 1,
    borderBottomColor: C.border,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  topBarIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 10,
    backgroundColor: 'rgba(163,230,53,0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: 'rgba(163,230,53,0.25)',
  },
  topBarTitle: {
    fontSize: 17,
    fontWeight: '800',
    color: C.text,
    letterSpacing: -0.2,
  },
  topBarSub: {
    fontSize: 12,
    color: C.muted,
    fontWeight: '500',
    marginTop: 1,
  },
  livePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(163,230,53,0.12)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: 'rgba(163,230,53,0.3)',
  },
  livePillOff: {
    backgroundColor: 'rgba(239,68,68,0.1)',
    borderColor: 'rgba(239,68,68,0.25)',
  },
  liveDot: {
    width: 7,
    height: 7,
    borderRadius: 4,
    backgroundColor: C.lime,
  },
  liveDotOff: {
    backgroundColor: C.red,
  },
  liveText: {
    color: C.lime,
    fontSize: 11,
    fontWeight: '800',
    letterSpacing: 1.2,
  },

  /* ─ Map ─ */
  mapWrapper: {
    position: 'relative',
    width: '100%',
  },
  map: {
    width: '100%',
  },
  coordPill: {
    position: 'absolute',
    top: 12,
    left: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(14,26,14,0.88)',
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderWidth: 1,
    borderColor: C.border,
  },
  coordText: {
    color: C.text,
    fontSize: 12,
    fontWeight: '600',
    fontFamily: 'monospace',
  },
  sosBtn: {
    position: 'absolute',
    bottom: 16,
    right: 16,
    width: 70,
    height: 70,
    borderRadius: 35,
    backgroundColor: C.red,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    shadowColor: C.red,
    shadowOpacity: 0.6,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 10,
    gap: 2,
  },
  sosBtnActive: {
    backgroundColor: C.redDeep,
  },
  sosLabel: {
    color: '#fff',
    fontSize: 11,
    fontWeight: '900',
    letterSpacing: 1.5,
  },

  /* ─ Markers ─ */
  userMarker: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  userMarkerInner: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#2563eb',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 3,
    borderColor: '#fff',
    zIndex: 2,
  },
  pulseCircle: {
    position: 'absolute',
    width: 62,
    height: 62,
    borderRadius: 31,
    backgroundColor: 'rgba(37,99,235,0.25)',
    zIndex: 1,
  },
  checkpointMarker: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkpointNumber: {
    position: 'absolute',
    color: '#fff',
    fontSize: 9,
    fontWeight: '900',
    bottom: 6,
  },

  /* ─ Bottom sheet ─ */
  sheet: {
    flex: 1,
    backgroundColor: C.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingTop: 10,
    paddingHorizontal: 18,
    paddingBottom: 20,
    borderTopWidth: 1,
    borderTopColor: C.border,
    marginTop: -20,
  },
  sheetHandle: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: C.border,
    alignSelf: 'center',
    marginBottom: 14,
  },
  rescueStatusCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    paddingHorizontal: 16,
    paddingVertical: 15,
    marginBottom: 14,
    borderRadius: 18,
    borderWidth: 1,
  },
  rescueStatusCardPending: {
    backgroundColor: 'rgba(127,29,29,0.24)',
    borderColor: 'rgba(249,115,22,0.42)',
  },
  rescueStatusCardAcknowledged: {
    backgroundColor: 'rgba(20,83,45,0.38)',
    borderColor: 'rgba(74,222,128,0.36)',
  },
  rescueStatusIconWrap: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: 'rgba(249,115,22,0.14)',
    borderWidth: 1,
    borderColor: 'rgba(249,115,22,0.25)',
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  rescueStatusIconWrapAcknowledged: {
    backgroundColor: 'rgba(163,230,53,0.14)',
    borderColor: 'rgba(163,230,53,0.24)',
  },
  rescueStatusContent: {
    flex: 1,
    gap: 5,
  },
  rescueStatusEyebrow: {
    color: C.muted,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 0.8,
    textTransform: 'uppercase',
  },
  rescueStatusTitle: {
    color: C.text,
    fontSize: 15,
    fontWeight: '800',
    letterSpacing: -0.2,
  },
  rescueStatusBody: {
    color: 'rgba(232,245,232,0.84)',
    fontSize: 12,
    lineHeight: 18,
    fontWeight: '600',
  },
  sheetHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    marginBottom: 14,
  },
  sheetHeaderText: {
    flex: 1,
    fontSize: 15,
    fontWeight: '700',
    color: C.text,
    letterSpacing: -0.2,
  },
  sheetCount: {
    fontSize: 12,
    color: C.muted,
    fontWeight: '600',
  },

  /* ─ Checkpoint horizontal cards ─ */
  cpScroll: {
    paddingRight: 4,
    gap: 10,
    paddingBottom: 4,
    marginBottom: 16,
  },
  cpCard: {
    width: 120,
    backgroundColor: C.bg,
    borderRadius: 14,
    padding: 13,
    borderWidth: 1,
    borderColor: C.border,
    gap: 6,
  },
  cpCardNear: {
    borderColor: C.lime,
    backgroundColor: 'rgba(163,230,53,0.06)',
  },
  cpBadge: {
    width: 28,
    height: 28,
    borderRadius: 8,
    backgroundColor: '#1a2e1a',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: C.border,
  },
  cpBadgeNear: {
    backgroundColor: C.limeDeep,
    borderColor: C.lime,
  },
  cpBadgeText: {
    color: C.text,
    fontSize: 13,
    fontWeight: '800',
  },
  cpName: {
    color: C.text,
    fontSize: 12,
    fontWeight: '700',
    lineHeight: 16,
  },
  cpDistRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  cpDist: {
    color: C.muted,
    fontSize: 11,
    fontWeight: '600',
  },
  cpDistNear: {
    color: C.lime,
  },
  nearTag: {
    backgroundColor: 'rgba(163,230,53,0.18)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
  nearTagText: {
    color: C.lime,
    fontSize: 10,
    fontWeight: '800',
    letterSpacing: 0.5,
  },

  /* ─ Finish button ─ */
  finishBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 10,
    backgroundColor: C.lime,
    paddingVertical: 17,
    borderRadius: 16,
    shadowColor: C.lime,
    shadowOpacity: 0.35,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  finishText: {
    color: '#0f1f0d',
    fontSize: 16,
    fontWeight: '900',
    letterSpacing: 1,
  },
})

/* ─────────────── MAP STYLE ─────────────── */
const customMapStyle = [
  { elementType: 'geometry', stylers: [{ color: '#1a2e1a' }] },
  { elementType: 'labels.text.fill', stylers: [{ color: '#7aad7a' }] },
  { elementType: 'labels.text.stroke', stylers: [{ color: '#0e1a0e' }] },
  { featureType: 'road', elementType: 'geometry', stylers: [{ color: '#253a25' }] },
  { featureType: 'water', elementType: 'geometry', stylers: [{ color: '#0a1a0a' }] },
  { featureType: 'poi.park', elementType: 'geometry', stylers: [{ color: '#1e3a1e' }] },
]
