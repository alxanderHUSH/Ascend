import { format } from 'date-fns'
import { Check, Sparkles } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { TextArea } from '../components/ui'
import { save } from '../lib/db'
import { useWhy } from '../lib/settings'
import type { Why } from '../lib/types'

const PROMPTS: { key: keyof Omit<Why, 'id' | 'createdAt' | 'updatedAt'>; title: string; hint: string }[] = [
  { key: 'whyStarted', title: 'Why I started', hint: 'The real reason, in your own words.' },
  { key: 'accomplish', title: 'What I want to accomplish', hint: 'Strength, energy, health, a number, a feeling.' },
  { key: 'motivates', title: 'What motivates me', hint: 'People, moments or ideas that get you moving.' },
  { key: 'habitsToBuild', title: 'Habits I want to build', hint: 'Small, repeatable things you want to be true.' },
  { key: 'lowMotivation', title: 'When motivation is low, remember…', hint: 'A note from you, to you, for the hard days.' },
]

/** The personal WHY. Autosaves as you type; the dashboard and (Stage 5) AI Coach read from it. */
export function WhyPage() {
  const why = useWhy()
  const [draft, setDraft] = useState<Why | null>(null)
  const [savedAt, setSavedAt] = useState<number | null>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => {
    if (why && !draft) setDraft(why)
  }, [why, draft])

  const update = (key: (typeof PROMPTS)[number]['key'], value: string) => {
    if (!draft) return
    const next = { ...draft, [key]: value }
    setDraft(next)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(async () => {
      const rec = await save<Why>('why', { ...next, id: 'me', createdAt: next.createdAt || undefined })
      setSavedAt(rec.updatedAt)
    }, 600)
  }

  if (!draft) return null

  return (
    <div className="mx-auto max-w-2xl">
      <div className="relative mb-6 overflow-hidden rounded-2xl border border-accent/30 bg-card p-6 sm:p-8">
        <div className="absolute -right-10 -top-10 size-40 rounded-full bg-accent opacity-[0.12] blur-2xl" />
        <Sparkles className="mb-3 size-6 text-accent" />
        <h1 className="font-display text-3xl font-extrabold tracking-tight">My WHY</h1>
        <p className="mt-2 max-w-md text-sm leading-relaxed text-text-2">
          This is yours. It shows up on your dashboard on the days you need it, and the AI Coach will use it to keep
          its encouragement personal. Edit it any time. It saves as you type.
        </p>
      </div>

      <div className="flex flex-col gap-5">
        {PROMPTS.map((p, i) => (
          <section key={p.key} className="rounded-xl border border-line bg-card p-5">
            <div className="mb-1 flex items-baseline gap-2">
              <span className="font-display text-sm font-extrabold text-accent tabular">0{i + 1}</span>
              <h2 className="font-display text-base font-bold">{p.title}</h2>
            </div>
            <p className="mb-3 text-xs text-text-2">{p.hint}</p>
            <TextArea
              aria-label={p.title}
              value={draft[p.key]}
              onChange={(e) => update(p.key, e.target.value)}
              className="bg-bg-2"
              rows={3}
            />
          </section>
        ))}
      </div>
      <p className="mt-4 flex h-5 items-center gap-1.5 text-xs text-text-2" aria-live="polite">
        {savedAt && (
          <>
            <Check className="size-3.5 text-good" /> Saved {format(savedAt, 'h:mm:ss a')}
          </>
        )}
      </p>
    </div>
  )
}
