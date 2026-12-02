import { createClient, type SupabaseClient } from '@supabase/supabase-js'

/**
 * Cloud sync is optional. Without these variables the app runs fully on-device.
 * The anon key is designed to be public; Row Level Security in
 * supabase/migrations/0001_init.sql is what keeps each user's rows private.
 */
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export const cloudConfigured = Boolean(url && anonKey)

export const supabase: SupabaseClient | null = cloudConfigured
  ? createClient(url!, anonKey!, { auth: { persistSession: true, autoRefreshToken: true } })
  : null
