// app/api/location/route.ts
import { supabase } from '@/utils/supabase'

function normalizeBatteryLevel(value: unknown) {
  const numericValue =
    typeof value === 'number'
      ? value
      : (typeof value === 'string' ? Number(value) : NaN)
  if (!Number.isFinite(numericValue)) return null

  const percent = numericValue >= 0 && numericValue <= 1 ? numericValue * 100 : numericValue
  return Math.max(0, Math.min(100, Math.floor(percent)))
}

export async function POST(req: Request) {
  try {
    const body = await req.json()
    const { hiker_id, latitude, longitude, battery_level } = body

    if (!hiker_id || latitude === null || latitude === undefined || longitude === null || longitude === undefined) {
      return new Response(
        JSON.stringify({ error: 'Missing fields' }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    const batteryLevel = normalizeBatteryLevel(battery_level)
    const locationPayload = {
      hiker_id,
      latitude,
      longitude,
      battery_level: batteryLevel,
      battery_status:
        batteryLevel !== null && batteryLevel <= 20 ? 'LOW' : 'NORMAL',
      updated_at: new Date().toISOString(),
    }

    console.log('📍 location payload', locationPayload)
    console.log('🔋 battery level', batteryLevel)

    const { data, error } = await supabase
      .from('lokasi_pendaki')
      .upsert(locationPayload, { onConflict: 'hiker_id' })
      .select()

    if (error) {
      console.error('❌ Supabase/API update error', error)
      return new Response(
        JSON.stringify({ error: error.message }),
        {
          status: 400,
          headers: { 'Content-Type': 'application/json' },
        }
      )
    }

    console.log('✅ Supabase/API update success')

    return new Response(
      JSON.stringify({
        success: true,
        data,
      }),
      {
        status: 200,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  } catch (err) {
    console.error('❌ API LOCATION ERROR:', err)
    return new Response(
      JSON.stringify({ error: 'Server error' }),
      {
        status: 500,
        headers: { 'Content-Type': 'application/json' },
      }
    )
  }
}
