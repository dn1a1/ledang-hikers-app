import { supabase } from '@/utils/supabase'

export async function POST(req: Request) {
  try {
    const body = await req.json()
    console.log('REGISTER BODY:', body)

    const {
      // Original fields
      name,
      ic,
      phone,
      email,
      session_id,
      // New fields
      age,
      address,
      medical_condition,
      medical_condition_other,
      emergency_name,
      emergency_phone,
      emergency_relationship,
      // Backward compat
      emergency_contact,
    } = body
    console.log('EMAIL RECEIVED:', email)

    const normalizedEmail = String(email ?? '').trim().toLowerCase()
    console.log('NORMALIZED EMAIL:', normalizedEmail)

    /* ================= VALIDATION ================= */
    const missingFields: string[] = []

    if (!name)                  missingFields.push('name')
    if (!ic)                    missingFields.push('ic')
    if (!phone)                 missingFields.push('phone')
    if (!email)                 missingFields.push('email')
    if (!session_id)            missingFields.push('session_id')
    if (!age)                   missingFields.push('age')
    if (!address)               missingFields.push('address')
    if (!medical_condition)     missingFields.push('medical_condition')
    if (!emergency_name)        missingFields.push('emergency_name')
    if (!emergency_phone)       missingFields.push('emergency_phone')
    if (!emergency_relationship) missingFields.push('emergency_relationship')

    if (missingFields.length > 0) {
      return new Response(
        JSON.stringify({
          error: 'Maklumat tidak lengkap',
          missing: missingFields,
        }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

    if (!emailRegex.test(normalizedEmail)) {
      return new Response(
        JSON.stringify({ error: 'Email tidak sah' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    /* ================= INSERT HIKER ================= */
    const { data: hiker, error: hikerError } = await supabase
      .from('hikers')
      .insert({
        name,
        ic,
        phone,
        email: normalizedEmail,
        age: Number(age),
        address,
        medical_condition,
        // Only persist the free-text field when condition is "Lain-lain"
        medical_condition_other:
          medical_condition === 'Lain-lain'
            ? (medical_condition_other ?? null)
            : null,
        emergency_name,
        emergency_phone,
        emergency_relationship,
        // Keep legacy column populated for backward compat
        emergency_contact: emergency_contact ?? emergency_phone,
      })
      .select('id, name, email')
      .single()

    if (hikerError || !hiker) {
      console.error('❌ HIKER INSERT ERROR:', hikerError)
      return new Response(
        JSON.stringify({ error: hikerError?.message || 'Gagal daftar hiker' }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    console.log('INSERTED HIKER:', hiker)

    /* ================= INSERT DECLARATION (SESSION LINK) ================= */
    const { error: declarationError } = await supabase
      .from('declarations')
      .insert({
        hiker_id: hiker.id,     // bigint
        session_id: session_id, // uuid (qr_sessions.id)
      })

    if (declarationError) {
      console.error('❌ DECLARATION INSERT ERROR:', declarationError)

      // Rollback hiker row to avoid orphaned records
      await supabase.from('hikers').delete().eq('id', hiker.id)

      return new Response(
        JSON.stringify({ error: declarationError.message }),
        { status: 400, headers: { 'Content-Type': 'application/json' } }
      )
    }

    /* ================= SUCCESS RESPONSE ================= */
    return new Response(
      JSON.stringify({
        success: true,
        data: [
          {
            id: hiker.id,
            name: hiker.name,
            email: hiker.email,
          },
        ],
      }),
      { status: 200, headers: { 'Content-Type': 'application/json' } }
    )
  } catch (err) {
    console.error('❌ API DAFTAR ERROR:', err)
    return new Response(
      JSON.stringify({ error: 'Server error' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    )
  }
}
