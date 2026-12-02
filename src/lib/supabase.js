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

  // Single shared client for the whole app (never create a second one).
  if (!supabaseClient) {
    supabaseClient = createClient(supabaseUrl, publishableKey, {
      auth: {
        // Implicit flow: email links carry everything needed, so they also work
        // when opened in a different browser than the one that requested them
        // (e.g. iPhone Mail opens Safari, not the installed Taskly PWA).
        flowType: 'implicit',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  }

  return supabaseClient
}

// Which social sign-in providers are switched on in the Supabase Dashboard.
// Uses the public auth settings endpoint (publishable key only).
export async function getEnabledProviders() {
  const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
  const publishableKey = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
  if (!supabaseUrl || !publishableKey) return {}
  const response = await fetch(`${supabaseUrl}/auth/v1/settings`, {
    headers: { apikey: publishableKey },
  })
  if (!response.ok) return {}
  const settings = await response.json()
  return settings?.external || {}
}
