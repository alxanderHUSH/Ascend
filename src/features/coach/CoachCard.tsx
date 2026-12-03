import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Loader2, MessageCircle, RefreshCw } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, CardHeader, Note } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { addCoachMessage, askCoach, CoachError, useCoachStatus } from '../../lib/coach'
import { db } from '../../lib/db'
import { dayKey } from '../../lib/dates'
import type { Settings } from '../../lib/types'
import { useTodayCheckin } from './Checkin'

let inFlight = false

/** Dashboard: today's personal message (generated once a day) and the check-in prompt. */
export function CoachCard({ settings }: { settings: Settings }) {
  const { session } = useAuth()
  const status = useCoachStatus(session)
  const today = dayKey()
  const message = useLiveQuery(async () => (await db.coach.where('date').equals(today).filter((m) => m.kind === 'daily').last()) ?? null, [today])
  const checkin = useTodayCheckin()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const generate = useCallback(async () => {
    if (inFlight) return
    inFlight = true
    setLoading(true)
    setError(null)
    await db.meta.put({ key: 'coachDailyTried', value: today })
    try {
      const text = await askCoach({ settings, mode: 'daily', history: [] })
      await addCoachMessage('assistant', text, 'daily', today)
    } catch (e) {
      setError(e instanceof CoachError ? e.message : 'Could not load today’s message.')
    } finally {
      inFlight = false
      setLoading(false)
    }
  }, [settings, today])

  // Once per day, automatically (a failed attempt isn't retried automatically, to avoid repeat charges).
  useEffect(() => {
    if (status !== 'ready' || message !== null) return
    db.meta.get('coachDailyTried').then((m) => {
      if (m?.value !== today) generate()
    })
  }, [status, message, today, generate])

  return (
    <Card>
      <CardHeader
        icon={<MessageCircle />}
        title="Coach"
        action={
          <Link to="/coach" className="text-xs font-semibold text-accent">
            Open <ChevronRight className="inline size-3.5" />
          </Link>
        }
      />
      <div className="flex flex-col gap-3">
        {status === 'ready' ? (
          message ? (
            <p className="whitespace-pre-wrap text-sm leading-relaxed">{message.text}</p>
          ) : loading ? (
            <p className="flex items-center gap-2 text-sm text-text-2">
              <Loader2 className="size-4 animate-spin" /> Writing today’s message…
            </p>
          ) : error ? (
            <div className="flex flex-col items-start gap-2">
              <Note>{error}</Note>
              <Button size="sm" onClick={generate}>
                <RefreshCw /> Try again
              </Button>
            </div>
          ) : (
            <Button size="sm" onClick={generate} className="self-start">
              Get today’s message
            </Button>
          )
        ) : status === 'checking' ? null : (
          <Note>
            {status === 'not_configured'
              ? 'Your AI coach isn’t connected yet (it needs a Claude API key on the server). Check-ins work now.'
              : status === 'signin'
                ? 'Sign in under Profile to get personal messages from your coach.'
                : 'The coach needs a connection.'}
          </Note>
        )}
        <div className="flex items-center gap-2 border-t border-line pt-3">
          <span className="text-xs text-text-2">
            {checkin ? `Checked in today · mood ${checkin.mood}/5, energy ${checkin.energy}/5` : 'How are you today?'}
          </span>
          <Link
            to="/coach?start=checkin"
            className="ml-auto inline-flex h-8 items-center rounded-lg bg-accent px-3 text-xs font-semibold text-on-accent hover:bg-accent-2"
          >
            {checkin ? 'Update' : 'Check in'}
          </Link>
        </div>
      </div>
    </Card>
  )
}
