import type { Session } from '@supabase/supabase-js'
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { cloudConfigured, supabase } from './supabase'
import { cleanupPhotoBlobs, uploadPendingPhotos } from './photos'
import { lastSyncAt, syncNow } from './sync'

interface AuthState {
  configured: boolean
  session: Session | null
  syncing: boolean
  lastSync: number | null
  syncError: string | null
  sync: () => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null)
  const [syncing, setSyncing] = useState(false)
  const [lastSync, setLastSync] = useState<number | null>(null)
  const [syncError, setSyncError] = useState<string | null>(null)
  const running = useRef(false)
  const again = useRef(false)

  const sync = useCallback(async (): Promise<void> => {
    if (!supabase) return
    // A sync requested mid-run (e.g. right after adding a photo) runs once more when this one ends.
    if (running.current) {
      again.current = true
      return
    }
    running.current = true
    setSyncing(true)
    setSyncError(null)
    try {
      // Photos first, so their "uploaded" flag goes out in the same record sync.
      const photos = await uploadPendingPhotos().catch(() => ({ uploaded: 0, failed: 1 }))
      await syncNow()
      await cleanupPhotoBlobs()
      setLastSync(await lastSyncAt())
      if (photos.failed) setSyncError('Some progress photos could not be backed up yet. They are safe on this device and will retry.')
    } catch (e) {
      setSyncError(e instanceof Error ? e.message : String(e))
    } finally {
      running.current = false
      setSyncing(false)
    }
    if (again.current) {
      again.current = false
      await sync()
    }
  }, [])

  useEffect(() => {
    lastSyncAt().then(setLastSync)
    if (!supabase) return
    supabase.auth.getSession().then(({ data }) => setSession(data.session))
    const { data } = supabase.auth.onAuthStateChange((_evt, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  // Sync on sign-in, when the app returns to the foreground, and every 5 minutes while open.
  useEffect(() => {
    if (!session) return
    sync()
    const onVis = () => document.visibilityState === 'visible' && sync()
    document.addEventListener('visibilitychange', onVis)
    const t = setInterval(sync, 5 * 60 * 1000)
    return () => {
      document.removeEventListener('visibilitychange', onVis)
      clearInterval(t)
    }
  }, [session, sync])

  const signOut = useCallback(async () => {
    await supabase?.auth.signOut()
  }, [])

  return (
    <Ctx.Provider value={{ configured: cloudConfigured, session, syncing, lastSync, syncError, sync, signOut }}>
      {children}
    </Ctx.Provider>
  )
}

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth outside AuthProvider')
  return v
}
