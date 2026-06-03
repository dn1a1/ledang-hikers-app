import { createClient } from '@supabase/supabase-js'

// 🔑 Ambil dari env (Expo way yang betul)
const supabaseUrl = process.env.EXPO_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY

// ❗ Safety check
if (!supabaseUrl || !supabaseAnonKey) {
  console.error('❌ SUPABASE ENV MISSING', {
    supabaseUrl,
    supabaseAnonKey,
  })
  throw new Error('Supabase environment variables are missing')
}

// ✅ SINGLETON SUPABASE CLIENT (declare SEKALI SAHAJA)
export const supabase = createClient(
  supabaseUrl,
  supabaseAnonKey
)
