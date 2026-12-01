import { createClient } from '@supabase/supabase-js'

let supabaseClient

export function getSupabaseClient() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY

  if (!supabaseUrl || !publishableKey) {
    throw new Error(
      'Supabase is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY in .env, then restart Vite.',
    )
  }

  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl, publishableKey)
  }

  return supabaseClient
}
