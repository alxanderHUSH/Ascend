import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { Button, Field, Input, Segmented } from '../../components/ui'
import { db, save } from '../../lib/db'
import { dayKey } from '../../lib/dates'
import type { DailyCheckin } from '../../lib/types'

const SCALE = [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }))

export const checkinId = (date: string) => `checkin_${date}`

export function useTodayCheckin() {
  const today = dayKey()
  return useLiveQuery(async () => (await db.checkins.get(checkinId(today))) ?? null, [today])
}

/** What the user sees in the chat for their check-in, and what the coach replies to. */
export function checkinText(c: Pick<DailyCheckin, 'mood' | 'energy' | 'stress' | 'focus' | 'note'>) {
  return [
    `Daily check-in. Mood ${c.mood}/5, energy ${c.energy}/5${c.stress ? `, stress ${c.stress}/5` : ''}.`,
    c.focus && `Today I want to: ${c.focus}`,
    c.note && c.note,
  ]
    .filter(Boolean)
    .join('\n')
}

/** Quick daily check-in. Saves on its own; the coach reply is optional. */
export function CheckinForm({ existing, onSaved, submitLabel = 'Save check-in' }: { existing?: DailyCheckin | null; onSaved: (c: DailyCheckin) => void; submitLabel?: string }) {
  const [mood, setMood] = useState<number | null>(null)
  const [energy, setEnergy] = useState<number | null>(null)
  const [stress, setStress] = useState<number | null>(null)
  const [focus, setFocus] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!existing) return
    setMood(existing.mood)
    setEnergy(existing.energy)
    setStress(existing.stress)
    setFocus(existing.focus)
    setNote(existing.note)
  }, [existing])

  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={async (e) => {
        e.preventDefault()
        if (!mood || !energy) return
        setBusy(true)
        const date = dayKey()
        const c = await save<DailyCheckin>('checkins', {
          id: checkinId(date),
          createdAt: existing?.createdAt,
          date,
          mood,
          energy,
          stress,
          focus: focus.trim(),
          note: note.trim(),
        })
        setBusy(false)
        onSaved(c)
      }}
    >
      <Field label="Mood (1 low – 5 great)">{() => <Segmented label="Mood" value={mood} onChange={setMood} options={SCALE} />}</Field>
      <Field label="Energy (1 low – 5 high)">{() => <Segmented label="Energy" value={energy} onChange={setEnergy} options={SCALE} />}</Field>
      <Field label="Stress (optional)">{() => <Segmented label="Stress" value={stress} onChange={setStress} options={SCALE} />}</Field>
      <Field label="One thing you want to do today">
        {(id) => <Input id={id} value={focus} onChange={(e) => setFocus(e.target.value)} placeholder="Optional, e.g. hit my protein, 20 min walk" maxLength={160} />}
      </Field>
      <Field label="Anything on your mind?">
        {(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" maxLength={500} />}
      </Field>
      <Button type="submit" variant="primary" disabled={!mood || !energy || busy}>
        {submitLabel}
      </Button>
    </form>
  )
}
