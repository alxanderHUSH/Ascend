import { useLiveQuery } from 'dexie-react-hooks'
import { mergeSleep } from '../../lib/progress'
import { Moon, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Button, Card, CardHeader, Field, IconButton, Input, Note, Segmented, Sheet, SourceBadge, Stat, TextArea } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey, lastNDays } from '../../lib/dates'
import type { Settings, SleepLog } from '../../lib/types'
import { formatHours } from '../../lib/units'

const SCALE = [1, 2, 3, 4, 5].map((v) => ({ value: v, label: String(v) }))

export function SleepCard({ settings }: { settings: Settings }) {
  const today = dayKey()
  const entry = useLiveQuery(() => db.sleep.where('date').equals(today).first(), [today])
  const avg = useLiveQuery(async () => {
    const days = lastNDays(7)
    const [logs, apple] = await Promise.all([
      db.sleep.where('date').between(days[0], days[6], true, true).toArray(),
      db.healthDaily.where('date').between(days[0], days[6], true, true).filter((h) => h.metric === 'sleep_hours').toArray(),
    ])
    // A manual check-in wins over Apple Health for the same night.
    const nights = mergeSleep(logs, apple)
    if (!nights.length) return null
    return { hours: nights.reduce((s, r) => s + r.hours, 0) / nights.length, n: nights.length }
  }, [])
  const apple = useLiveQuery(() => db.healthDaily.get(`hk_${today}_sleep_hours`), [today])
  const [open, setOpen] = useState(false)

  return (
    <Card>
      <CardHeader
        icon={<Moon />}
        title="Sleep & recovery"
        action={
          <IconButton label={entry ? 'Edit last night' : 'Log last night'} onClick={() => setOpen(true)}>
            {entry ? <Pencil /> : <Plus />}
          </IconButton>
        }
      />
      {entry ? (
        <div className="flex flex-col gap-3">
          <div className="flex items-end justify-between gap-3">
            <Stat value={formatHours(entry.hours)} label={`Last night · goal ${settings.goals.sleepHours}h`} />
            <SourceBadge source={entry.source} />
          </div>
          <div className="grid grid-cols-3 gap-2">
            <Score label="Quality" v={entry.quality} />
            <Score label="Energy" v={entry.energy} />
            <Score label="Soreness" v={entry.soreness} />
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          {apple && (
            <div className="flex w-full items-end justify-between gap-3">
              <Stat value={formatHours(Math.round(apple.value * 4) / 4)} label={`Last night · goal ${settings.goals.sleepHours}h`} />
              <SourceBadge source="apple_health" />
            </div>
          )}
          <Note>{apple ? 'Add how you feel (quality, energy, soreness) to round out the check-in.' : 'How did you sleep? A 10-second check-in helps spot recovery trends over time.'}</Note>
          <Button variant="primary" size="sm" onClick={() => setOpen(true)}>
            <Plus /> {apple ? 'Check in' : 'Log last night'}
          </Button>
        </div>
      )}
      {avg && (
        <p className="mt-3 border-t border-line pt-3 text-xs text-text-2">
          7-day average <b className="text-text">{formatHours(avg.hours)}</b> across {avg.n} night
          {avg.n === 1 ? '' : 's'}
        </p>
      )}
      <SleepSheet open={open} onClose={() => setOpen(false)} existing={entry} date={today} />
    </Card>
  )
}

function Score({ label, v }: { label: string; v: number | null }) {
  return (
    <div className="rounded-lg bg-bg-2 px-2.5 py-2">
      <div className="text-[11px] text-text-2">{label}</div>
      <div className="font-display tabular text-lg font-bold">
        {v ?? '–'}
        <span className="text-xs text-text-2">/5</span>
      </div>
    </div>
  )
}

export function SleepSheet({
  open,
  onClose,
  existing,
  date,
  onDateChange,
}: {
  open: boolean
  onClose: () => void
  existing?: SleepLog
  date: string
  /** When given, the sheet shows a date field so past nights can be logged. */
  onDateChange?: (d: string) => void
}) {
  const apple = useLiveQuery(() => db.healthDaily.get(`hk_${date}_sleep_hours`), [date])
  const [hours, setHours] = useState('')
  const [quality, setQuality] = useState<number | null>(null)
  const [energy, setEnergy] = useState<number | null>(null)
  const [soreness, setSoreness] = useState<number | null>(null)
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open) return
    setHours(existing ? String(existing.hours) : apple ? String(Math.round(apple.value * 4) / 4) : '')
    setQuality(existing?.quality ?? null)
    setEnergy(existing?.energy ?? null)
    setSoreness(existing?.soreness ?? null)
    setNotes(existing?.notes ?? '')
  }, [open, existing, apple])

  const h = parseFloat(hours)
  const valid = h > 0 && h <= 24

  const submit = async () => {
    if (!valid) return
    await save<SleepLog>('sleep', {
      id: existing?.id ?? uid(),
      createdAt: existing?.createdAt,
      date,
      hours: Math.round(h * 100) / 100,
      quality,
      energy,
      soreness,
      notes: notes.trim(),
      source: existing?.source ?? 'manual',
    })
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit sleep check-in' : 'Sleep check-in'}
      footer={
        <div className="flex gap-2">
          {existing && (
            <Button
              variant="danger"
              onClick={async () => {
                await remove('sleep', existing.id)
                onClose()
              }}
            >
              <Trash2 /> Delete
            </Button>
          )}
          <Button variant="primary" className="ml-auto" disabled={!valid} onClick={submit}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        {onDateChange && (
          <Field label="Morning of" hint="The date you woke up">
            {(id) => <Input id={id} type="date" value={date} max={dayKey()} onChange={(e) => e.target.value && onDateChange(e.target.value)} />}
          </Field>
        )}
        <Field label="Hours slept" hint={apple && !existing ? `Filled in from Apple Health (${formatHours(Math.round(apple.value * 4) / 4)}). Change it if you like.` : 'e.g. 7.5 for seven and a half hours'}>
          {(id) => (
            <Input
              id={id}
              type="number"
              inputMode="decimal"
              min="0"
              max="24"
              step="0.25"
              value={hours}
              onChange={(e) => setHours(e.target.value)}
              autoFocus
            />
          )}
        </Field>
        <Field label="Sleep quality (1 poor – 5 great)">{() => <Segmented label="Sleep quality" value={quality} options={SCALE} onChange={setQuality} />}</Field>
        <Field label="Energy today (1 low – 5 high)">{() => <Segmented label="Energy" value={energy} options={SCALE} onChange={setEnergy} />}</Field>
        <Field label="Muscle soreness (1 none – 5 very)">{() => <Segmented label="Soreness" value={soreness} options={SCALE} onChange={setSoreness} />}</Field>
        <Field label="Recovery notes">
          {(id) => <TextArea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />}
        </Field>
      </div>
    </Sheet>
  )
}
