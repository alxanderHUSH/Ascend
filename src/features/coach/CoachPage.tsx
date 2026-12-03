import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarCheck, CloudOff, HeartHandshake, KeyRound, Loader2, MessageCircle, Search, Send, Trash2 } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Button, Card, CardHeader, cx, IconButton, Note, PageHeader } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { addCoachMessage, askCoach, CoachError, chatHistory, useCoachStatus, type CoachStatus } from '../../lib/coach'
import { db, remove } from '../../lib/db'
import type { CoachKind, Settings } from '../../lib/types'
import { CheckinForm, checkinText, useTodayCheckin } from './Checkin'

const ACTIONS: { kind: CoachKind; label: string; prompt: string; icon: typeof Search }[] = [
  { kind: 'review', label: 'Review my week', prompt: 'Can you review my week?', icon: CalendarCheck },
  { kind: 'patterns', label: 'Spot patterns', prompt: 'What patterns do you notice in my data?', icon: Search },
  { kind: 'tough_day', label: 'Tough day', prompt: "I'm having a tough day.", icon: HeartHandshake },
]

export function CoachPage({ settings }: { settings: Settings }) {
  const { session } = useAuth()
  const status = useCoachStatus(session)
  const messages = useLiveQuery(() => chatHistory(), [])
  const checkin = useTodayCheckin()
  const [pending, setPending] = useState<string | null>(null) // streaming reply
  const [error, setError] = useState<{ msg: string; retry: () => void } | null>(null)
  const [input, setInput] = useState('')
  const [showCheckin, setShowCheckin] = useState(false)
  const [params, setParams] = useSearchParams()
  const endRef = useRef<HTMLDivElement>(null)
  const ready = status === 'ready'

  const run = useCallback(
    async (kind: CoachKind, userText: string) => {
      setError(null)
      await addCoachMessage('user', userText, kind)
      const history = (await chatHistory(14)).map((m) => ({ role: m.role, text: m.text }))
      setPending('')
      try {
        const reply = await askCoach({ settings, mode: kind, history, onText: setPending })
        await addCoachMessage('assistant', reply, kind)
      } catch (e) {
        const msg = e instanceof CoachError ? e.message : 'The coach could not reply. Try again.'
        setError({
          msg,
          retry: async () => {
            // Remove the unanswered message and send it again.
            const last = (await chatHistory(1))[0]
            if (last?.role === 'user') await remove('coach', last.id)
            run(kind, userText)
          },
        })
      } finally {
        setPending(null)
      }
    },
    [settings],
  )

  // Deep links from notifications: /coach?start=checkin | review
  useEffect(() => {
    const start = params.get('start')
    if (!start || status === 'checking') return
    setParams({}, { replace: true })
    if (start === 'checkin') setShowCheckin(true)
    if (start === 'review' && ready) run('review', 'Can you review my week?')
  }, [params, setParams, status, ready, run])

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: 'end' })
  }, [messages?.length, pending])

  const busy = pending !== null

  return (
    <>
      <PageHeader
        title="Coach"
        subtitle="Encouragement and ideas based on what you actually log"
        action={
          messages && messages.length > 0 ? (
            <IconButton
              label="Clear conversation"
              onClick={async () => {
                if (!confirm('Clear the whole conversation? Check-ins are kept.')) return
                const ids = (await db.coach.toArray()).filter((m) => m.kind !== 'daily').map((m) => m.id)
                for (const id of ids) await remove('coach', id)
              }}
            >
              <Trash2 />
            </IconButton>
          ) : undefined
        }
      />

      <StatusBanner status={status} />

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card className="flex min-h-[50dvh] flex-col !p-0">
          <div className="flex-1 space-y-3 overflow-y-auto p-4" aria-live="polite">
            {messages?.length === 0 && pending === null && (
              <div className="py-6 text-center">
                <MessageCircle className="mx-auto mb-2 size-6 text-accent" />
                <p className="font-display font-bold">Talk to your coach</p>
                <p className="mx-auto mt-1 max-w-sm text-sm text-text-2">
                  It sees a summary of your training, food, water, habits, check-ins and Apple Health totals, so its suggestions fit your week.
                </p>
              </div>
            )}
            {messages?.map((m) => <Bubble key={m.id} role={m.role} text={m.text} time={m.createdAt} />)}
            {pending !== null && (
              <Bubble role="assistant" text={pending || ''} typing={!pending} />
            )}
            {error && (
              <div role="alert" className="rounded-lg border border-accent/40 bg-accent-soft px-3 py-2 text-sm">
                {error.msg}{' '}
                <button type="button" className="font-semibold text-accent underline" onClick={error.retry}>
                  Try again
                </button>
              </div>
            )}
            <div ref={endRef} />
          </div>

          <div className="border-t border-line p-3">
            <div className="mb-2 flex gap-1.5 overflow-x-auto">
              {ACTIONS.map((a) => (
                <button
                  key={a.kind}
                  type="button"
                  disabled={!ready || busy}
                  onClick={() => run(a.kind, a.prompt)}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-line px-3 py-1.5 text-xs font-semibold text-text-2 hover:border-accent hover:text-text disabled:opacity-40"
                >
                  <a.icon className="size-3.5" /> {a.label}
                </button>
              ))}
            </div>
            <form
              className="flex gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                const t = input.trim()
                if (!t || !ready || busy) return
                setInput('')
                run('chat', t)
              }}
            >
              <textarea
                aria-label="Message the coach"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey && !('ontouchstart' in window)) {
                    e.preventDefault()
                    e.currentTarget.form?.requestSubmit()
                  }
                }}
                rows={1}
                maxLength={2000}
                placeholder={ready ? 'Message your coach…' : 'Coach not available yet'}
                disabled={!ready}
                className="max-h-32 min-h-10 flex-1 resize-none rounded-lg border border-line bg-bg-2 px-3 py-2 text-sm focus:border-accent focus:outline-none disabled:opacity-50"
              />
              <Button type="submit" variant="primary" disabled={!ready || busy || !input.trim()} aria-label="Send">
                {busy ? <Loader2 className="animate-spin" /> : <Send />}
              </Button>
            </form>
          </div>
        </Card>

        <div className="flex flex-col gap-4">
          <Card>
            <CardHeader icon={<CalendarCheck />} title="Daily check-in" meta={checkin ? 'done today' : undefined} />
            {checkin && !showCheckin ? (
              <div className="flex flex-col gap-2">
                <p className="text-sm">
                  Mood <b>{checkin.mood}</b>/5 · energy <b>{checkin.energy}</b>/5{checkin.stress ? <> · stress <b>{checkin.stress}</b>/5</> : null}
                </p>
                {checkin.focus && <p className="text-sm text-text-2">Focus: {checkin.focus}</p>}
                <Button size="sm" onClick={() => setShowCheckin(true)}>
                  Update
                </Button>
              </div>
            ) : (
              <CheckinForm
                existing={checkin}
                submitLabel={ready ? 'Check in with coach' : 'Save check-in'}
                onSaved={(c) => {
                  setShowCheckin(false)
                  if (ready) run('checkin', checkinText(c))
                }}
              />
            )}
          </Card>
          <Note>
            The coach is supportive, not medical advice. It never shames missed days and won't suggest extreme diets or training through pain.
          </Note>
        </div>
      </div>
    </>
  )
}

function Bubble({ role, text, time, typing }: { role: 'user' | 'assistant'; text: string; time?: number; typing?: boolean }) {
  return (
    <div className={cx('flex', role === 'user' ? 'justify-end' : 'justify-start')}>
      <div
        className={cx(
          'max-w-[85%] whitespace-pre-wrap rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed',
          role === 'user' ? 'rounded-br-md bg-accent text-on-accent' : 'rounded-bl-md border border-line bg-bg-2',
        )}
      >
        {typing ? (
          <span className="inline-flex items-center gap-1.5 text-text-2">
            <Loader2 className="size-3.5 animate-spin" /> Thinking…
          </span>
        ) : (
          text
        )}
        {time && <div className={cx('mt-1 text-[10px]', role === 'user' ? 'text-on-accent/70' : 'text-text-2')}>{format(new Date(time), 'MMM d, h:mm a')}</div>}
      </div>
    </div>
  )
}

export function StatusBanner({ status }: { status: CoachStatus }) {
  if (status === 'ready' || status === 'checking') return null
  const content =
    status === 'not_configured' ? (
      <>
        <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" />
        <p>
          <b className="text-text">The AI coach isn't connected yet.</b> It needs a Claude API key on the server (<code>ANTHROPIC_API_KEY</code> in
          Vercel). Until then nothing here is simulated; your check-ins still save.
        </p>
      </>
    ) : status === 'signin' ? (
      <>
        <KeyRound className="mt-0.5 size-4 shrink-0 text-accent" />
        <p>
          <b className="text-text">Sign in to use the coach.</b>{' '}
          <Link to="/profile#account" className="font-semibold text-accent">
            Profile → Account & sync
          </Link>
        </p>
      </>
    ) : (
      <>
        <CloudOff className="mt-0.5 size-4 shrink-0 text-accent" />
        <p>{status === 'offline' ? "You're offline. The coach needs a connection; check-ins still save." : 'Cloud sync is not configured for this build, so the coach is unavailable.'}</p>
      </>
    )
  return <div className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-card px-3.5 py-3 text-sm text-text-2">{content}</div>
}
