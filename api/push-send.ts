/**
 * POST /api/push-send   (called by the database every 5 minutes, see 0004_coach_and_push.sql)
 * Header: x-push-secret. Body: { items: [{ endpoint, p256dh, auth, type, label, reminder_id }] }
 *
 * POST /api/push-send?test=1   (called by the app's "Send a test" button)
 * Header: Authorization: Bearer <Supabase token>. Body: { subscription: PushSubscriptionJSON }
 *
 * Server-only settings (Vercel → Settings → Environment Variables):
 *   VAPID_PRIVATE_KEY – required. Pairs with VITE_VAPID_PUBLIC_KEY in the app.
 */
import * as webpush from 'web-push'
import { json, rpc, signedInUser } from './_supabase.js'

const PUBLIC_KEY = process.env.VITE_VAPID_PUBLIC_KEY || 'BPwffZjIEYUvtF3-84By1qbxl12PUIGqDiIq8oPjFTVr9QcnUlyEg8vLNTA4Ts2KLkkdQXV1-Lpwbe44HTY6fMs'
const SUBJECT = process.env.VAPID_SUBJECT || 'https://ascend-ten-wheat.vercel.app'

type Kind = 'checkin' | 'workout' | 'water' | 'meal' | 'grocery' | 'sleep' | 'review' | 'motivation'

// Friendly, never guilt-based. A different line is picked each day.
const COPY: Record<Kind, { lines: string[]; url: string }> = {
  checkin: { url: '/coach?start=checkin', lines: ['Take a moment to check in with yourself today.', 'How are you feeling today? A 20-second check-in helps.', 'Quick check-in: energy, mood, and one focus for today.'] },
  workout: { url: '/training', lines: ['Your planned workout is up. Even a shorter session counts.', 'Training time. Start with the first set and see how you feel.', 'Workout on the plan today. Show up, that’s the win.'] },
  water: { url: '/', lines: ['Quick water break? A few sips adds up.', 'Time for some water.', 'Hydration check: grab a glass of water.'] },
  meal: { url: '/nutrition', lines: ['Log what you ate when you get a sec.', 'A quick food log keeps your week accurate.', 'Got a minute? Add today’s meals.'] },
  grocery: { url: '/nutrition/grocery', lines: ['Grocery run today? Your list is ready.', 'Your grocery list is waiting for you.'] },
  sleep: { url: '/', lines: ['Time to start winding down.', 'Screens down soon. Tomorrow-you will thank you.'] },
  review: { url: '/coach?start=review', lines: ['Your weekly review is ready when you are.', 'Take five minutes to look back on your week.'] },
  motivation: {
    url: '/coach',
    lines: [
      'Consistency matters more than perfection.',
      'Focus on what you can control today.',
      'Small steps, repeated, are how progress happens.',
      'You don’t need a perfect day, just a good next choice.',
      'Rest days are part of the plan too.',
    ],
  },
}

function message(type: string, label: string) {
  const c = COPY[(type as Kind) in COPY ? (type as Kind) : 'motivation']
  const day = Math.floor(Date.now() / 86400000)
  const body = c.lines[day % c.lines.length]
  return JSON.stringify({ title: label?.slice(0, 80) || 'Ascend', body, url: c.url, tag: `ascend-${type}` })
}

function configure(): Response | null {
  const priv = process.env.VAPID_PRIVATE_KEY?.trim()
  if (!priv) return json({ error: 'Notifications are not set up yet: VAPID_PRIVATE_KEY is missing on the server.', code: 'not_configured' }, 503)
  try {
    webpush.setVapidDetails(SUBJECT, PUBLIC_KEY, priv.replace(/^["']|["']$/g, ''))
  } catch {
    return json({ error: 'VAPID_PRIVATE_KEY in Vercel is not a valid key. Paste it again exactly and redeploy.' }, 503)
  }
  return null
}

interface Item {
  endpoint: string
  p256dh: string
  auth: string
  type: string
  label: string
}

async function send(sub: { endpoint: string; keys: { p256dh: string; auth: string } }, payload: string) {
  try {
    await webpush.sendNotification(sub, payload, { TTL: 60 * 60, urgency: 'normal' })
    return 'ok' as const
  } catch (e) {
    const code = (e as { statusCode?: number }).statusCode
    return code === 404 || code === 410 ? ('gone' as const) : ('failed' as const)
  }
}

export async function POST(request: Request): Promise<Response> {
  const notReady = configure()
  if (notReady) return notReady
  const url = new URL(request.url)

  // ---- Test from the app: send to the caller's own subscription.
  if (url.searchParams.get('test')) {
    const user = await signedInUser(request)
    if (user instanceof Response) return user
    const { subscription } = (await request.json().catch(() => ({}))) as { subscription?: { endpoint?: string; keys?: { p256dh?: string; auth?: string } } }
    const s = subscription
    if (!s?.endpoint?.startsWith('https://') || !s.keys?.p256dh || !s.keys.auth) return json({ error: 'This device has no notification subscription.' }, 400)
    const r = await send(
      { endpoint: s.endpoint, keys: { p256dh: s.keys.p256dh, auth: s.keys.auth } },
      JSON.stringify({ title: 'Ascend', body: 'Notifications are working. Nice.', url: '/profile#reminders', tag: 'ascend-test' }),
    )
    return r === 'ok' ? json({ ok: true }) : json({ error: r === 'gone' ? 'This device’s subscription expired. Turn notifications off and on again.' : 'The push service refused the test.' }, 502)
  }

  // ---- Scheduled batch from the database.
  const secret = request.headers.get('x-push-secret') ?? ''
  if (!secret) return json({ error: 'forbidden' }, 403)
  const ok = await rpc<boolean>('push_check_secret', { secret }).catch(() => ({ data: false }))
  if (ok.data !== true) return json({ error: 'forbidden' }, 403)

  const { items } = (await request.json().catch(() => ({}))) as { items?: Item[] }
  const list = (items ?? []).slice(0, 500)
  const results = await Promise.all(list.map((i) => send({ endpoint: i.endpoint, keys: { p256dh: i.p256dh, auth: i.auth } }, message(i.type, i.label))))
  const gone = list.filter((_, n) => results[n] === 'gone').map((i) => i.endpoint)
  if (gone.length) await rpc('push_drop', { secret, endpoints: gone }).catch(() => null)
  return json({ sent: results.filter((r) => r === 'ok').length, gone: gone.length, failed: results.filter((r) => r === 'failed').length })
}
