import { useEffect } from 'react'
import { db } from './db'
import { supabase } from './supabase'
import type { Reminder } from './types'

/**
 * Phone notifications via Web Push.
 * On iPhone this works for the home-screen app on iOS 16.4+ once the user allows it.
 * The subscription and reminder schedule are stored in Supabase; the database sends
 * due reminders to /api/push-send every 5 minutes (see 0004_push_notifications.sql).
 */

const PUBLIC_KEY = import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined
const META = 'pushEnabled'

export type PushSupport = 'ok' | 'install' | 'unsupported' | 'no_key'

const isIOS = () => /iPad|iPhone|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
const standalone = () => window.matchMedia?.('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true

export function pushSupport(): PushSupport {
  if (!PUBLIC_KEY) return 'no_key'
  const has = 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window
  if (isIOS() && !standalone()) return 'install' // iOS only allows push for home-screen apps
  return has ? 'ok' : 'unsupported'
}

function keyBytes(base64: string) {
  const pad = '='.repeat((4 - (base64.length % 4)) % 4)
  const raw = atob((base64 + pad).replace(/-/g, '+').replace(/_/g, '/'))
  return Uint8Array.from(raw, (c) => c.charCodeAt(0))
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!('serviceWorker' in navigator)) return null
  const reg = await navigator.serviceWorker.getRegistration()
  return (await reg?.pushManager.getSubscription()) ?? null
}

const toServer = (r: Reminder[]) => r.map(({ id, type, label, time, days, enabled }) => ({ id, type, label, time, days, enabled }))
const timeZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'

export async function saveSchedule(reminders: Reminder[]) {
  if (!supabase) return
  const { error } = await supabase.rpc('push_set_schedule', { tz: timeZone(), reminders: toServer(reminders) })
  if (error) throw new Error(/push_set_schedule|schema cache/i.test(error.message) ? 'Run the Stage 5 database update (0004_push_notifications.sql) in Supabase first.' : error.message)
}

/** Ask permission, subscribe this device and upload the schedule. Must run from a tap. */
export async function enablePush(reminders: Reminder[]): Promise<void> {
  if (!supabase) throw new Error('Cloud sync is not configured.')
  const { data } = await supabase.auth.getSession()
  if (!data.session) throw new Error('Sign in under Account & sync first. Notifications are sent from your account.')
  const perm = await Notification.requestPermission()
  if (perm !== 'granted')
    throw new Error(perm === 'denied' ? 'Notifications are blocked. On iPhone: Settings → Notifications → Ascend → Allow Notifications.' : 'Notifications were not allowed.')
  const reg = await navigator.serviceWorker.ready
  let sub = await reg.pushManager.getSubscription()
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(PUBLIC_KEY!) })
  const j = sub.toJSON()
  const { error } = await supabase.rpc('push_subscribe', { endpoint: j.endpoint, p256dh: j.keys?.p256dh, auth: j.keys?.auth })
  if (error) throw new Error(/push_subscribe|schema cache/i.test(error.message) ? 'Run the Stage 5 database update (0004_push_notifications.sql) in Supabase first.' : error.message)
  await saveSchedule(reminders)
  await db.meta.put({ key: META, value: 1 })
}

export async function disablePush(): Promise<void> {
  const sub = await currentSubscription()
  if (sub && supabase) await supabase.rpc('push_unsubscribe', { endpoint: sub.endpoint })
  await sub?.unsubscribe().catch(() => {})
  await db.meta.delete(META)
}

export async function sendTestPush(): Promise<void> {
  const sub = await currentSubscription()
  if (!sub) throw new Error('This device isn’t subscribed. Turn notifications on first.')
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
  const res = await fetch('/api/push-send?test=1', {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: JSON.stringify({ subscription: sub.toJSON() }),
  })
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error ?? `Test failed (${res.status}).`)
}

/** Keeps the server copy of the schedule in step whenever reminders change (here or via sync). */
export function usePushScheduleSync(reminders: Reminder[], signedIn: boolean) {
  const key = JSON.stringify(toServer(reminders))
  useEffect(() => {
    if (!signedIn || !supabase) return
    let cancelled = false
    const t = setTimeout(async () => {
      if (cancelled || !(await db.meta.get(META))) return
      if (!(await currentSubscription())) return
      const last = await db.meta.get('pushScheduleSent')
      const sig = `${timeZone()}|${key}`
      if (last?.value === sig) return
      try {
        await saveSchedule(JSON.parse(key))
        await db.meta.put({ key: 'pushScheduleSent', value: sig })
      } catch {
        /* retried on the next change or app start */
      }
    }, 800)
    return () => {
      cancelled = true
      clearTimeout(t)
    }
  }, [key, signedIn])
}
