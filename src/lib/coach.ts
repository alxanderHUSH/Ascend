import { useEffect, useState } from 'react'
import { buildCoachContext } from './coachContext'
import { db, save, uid } from './db'
import { dayKey } from './dates'
import { supabase } from './supabase'
import type { CoachKind, CoachMessage, Settings } from './types'

export type CoachStatus = 'checking' | 'ready' | 'not_configured' | 'signin' | 'offline' | 'no_cloud'

/** Whether the coach can be used right now: server key present and user signed in. */
export function useCoachStatus(session: unknown): CoachStatus {
  const [server, setServer] = useState<'checking' | 'yes' | 'no' | 'offline'>('checking')
  useEffect(() => {
    let alive = true
    fetch('/api/coach', { cache: 'no-store' })
      .then((r) => r.json())
      .then((d: { configured?: boolean }) => alive && setServer(d.configured ? 'yes' : 'no'))
      .catch(() => alive && setServer('offline'))
    return () => {
      alive = false
    }
  }, [])
  if (!supabase) return 'no_cloud'
  if (server === 'checking') return 'checking'
  if (server === 'offline') return 'offline'
  if (server === 'no') return 'not_configured'
  return session ? 'ready' : 'signin'
}

export class CoachError extends Error {}

/**
 * Ask the coach. `history` is the visible conversation (oldest first). Calls `onText` with the
 * growing reply. Returns the full reply text. Throws CoachError with a user-facing message.
 */
export async function askCoach(opts: {
  settings: Settings
  mode: CoachKind
  history: { role: 'user' | 'assistant'; text: string }[]
  onText?: (soFar: string) => void
  signal?: AbortSignal
}): Promise<string> {
  const { data } = (await supabase?.auth.getSession()) ?? { data: { session: null } }
  const token = data.session?.access_token
  if (!token) throw new CoachError('Sign in under Profile → Account & sync to use the coach.')
  const context = await buildCoachContext(opts.settings)
  let res: Response
  try {
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({ mode: opts.mode, context, messages: opts.history.map((m) => ({ role: m.role, content: m.text })) }),
      signal: opts.signal,
    })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new CoachError(navigator.onLine ? 'Could not reach the coach. Try again.' : 'You’re offline. The coach needs a connection.')
  }
  if (!res.ok || !res.body) {
    const d = await res.json().catch(() => ({}))
    throw new CoachError(d.error ?? `The coach couldn't reply (${res.status}).`)
  }
  const reader = res.body.getReader()
  const dec = new TextDecoder()
  let text = ''
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    text += dec.decode(value, { stream: true })
    const err = text.indexOf('\u0000')
    if (err >= 0) throw new CoachError(text.slice(err + 1).trim() || 'The coach could not reply.')
    opts.onText?.(text)
  }
  text = text.trim()
  if (!text) throw new CoachError('The coach returned an empty reply. Try again.')
  return text
}

export async function addCoachMessage(role: 'user' | 'assistant', text: string, kind: CoachKind, date = dayKey()) {
  return save<CoachMessage>('coach', { id: uid(), role, text, kind, date })
}

/** Conversation shown in the chat (daily dashboard messages are kept separate). */
export async function chatHistory(limit = 60): Promise<CoachMessage[]> {
  const all = await db.coach.orderBy('createdAt').toArray()
  return all.filter((m) => m.kind !== 'daily').slice(-limit)
}
