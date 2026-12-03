import { format, startOfWeek, subWeeks, addDays } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDownRight, ArrowUpRight, BarChart3, Footprints, Minus, Pencil, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, CardHeader, cx, Field, IconButton, Input, Note, PageHeader, Segmented, Sheet, SourceBadge, TextArea } from '../../components/ui'
import { CARDIO_ACTIVITIES } from '../../data/exercises'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey, parseDay, rangeDays, type RangeKey } from '../../lib/dates'
import { updateSettings } from '../../lib/settings'
import { displayToKm, formatDistance, formatDuration, formatPace, isDone, kmToDisplay, paceSec } from '../../lib/training'
import type { Settings, Workout } from '../../lib/types'
import { Bars, TrendLine } from './charts'

type Metric = 'pace' | 'hr' | 'distance'
const PERIODS: { value: Exclude<RangeKey, '6m' | 'all'>; label: string }[] = [
  { value: '7d', label: '7 days' },
  { value: '30d', label: '30 days' },
  { value: '90d', label: '90 days' },
  { value: '1y', label: '1 year' },
]

export function CardioPage({ settings }: { settings: Settings }) {
  const dist = settings.units.distance
  const all = useLiveQuery(async () => (await db.workouts.where('kind').equals('cardio').toArray()).filter(isDone).sort((a, b) => b.date.localeCompare(a.date) || (b.startedAt ?? 0) - (a.startedAt ?? 0)), [])
  const [activity, setActivity] = useState<string>('All')
  const [period, setPeriod] = useState<(typeof PERIODS)[number]['value']>('30d')
  const [metric, setMetric] = useState<Metric>('pace')
  const [editing, setEditing] = useState<Workout | 'new' | null>(null)
  const { hash } = useLocation()

  useEffect(() => {
    if (!hash || !all) return
    const el = document.getElementById(`cardio-${hash.slice(1)}`)
    el?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [hash, all])

  // Most-logged activity first; it is also the default filter, because pace only compares within one activity.
  const activities = useMemo(() => {
    const n = new Map<string, number>()
    for (const w of all ?? []) n.set(w.activity ?? 'Other', (n.get(w.activity ?? 'Other') ?? 0) + 1)
    return [...n.entries()].sort((a, b) => b[1] - a[1]).map(([a]) => a)
  }, [all])
  const [picked, setPicked] = useState(false)
  useEffect(() => {
    if (!picked && activities.length) setActivity(activities.length > 1 ? activities[0] : 'All')
  }, [activities, picked])
  const mixed = activity === 'All' && activities.length > 1
  const list = useMemo(() => (all ?? []).filter((w) => activity === 'All' || (w.activity ?? 'Other') === activity), [all, activity])

  const compare = useMemo(() => {
    const n = rangeDays(period)
    const now = new Date()
    const curFrom = dayKey(addDays(now, -(n - 1)))
    const prevFrom = dayKey(addDays(now, -(2 * n - 1)))
    const cur = list.filter((w) => w.date >= curFrom)
    const prev = list.filter((w) => w.date >= prevFrom && w.date < curFrom)
    const sum = (ws: Workout[]) => {
      const km = ws.reduce((s, w) => s + (w.distanceKm ?? 0), 0)
      const min = ws.reduce((s, w) => s + (w.durationMin ?? 0), 0)
      const withPace = ws.filter((w) => w.distanceKm && w.durationMin)
      const paceKm = withPace.reduce((s, w) => s + w.distanceKm!, 0)
      const paceMin = withPace.reduce((s, w) => s + w.durationMin!, 0)
      const hrs = ws.filter((w) => w.avgHr)
      return {
        sessions: ws.length,
        km,
        min,
        pace: paceSec(paceMin, paceKm, dist),
        hr: hrs.length ? hrs.reduce((s, w) => s + w.avgHr!, 0) / hrs.length : null,
      }
    }
    return { cur: sum(cur), prev: sum(prev) }
  }, [list, period, dist])

  const weekly = useMemo(() => {
    const start = startOfWeek(new Date(), { weekStartsOn: 1 })
    return Array.from({ length: 12 }, (_, i) => {
      const from = subWeeks(start, 11 - i)
      const a = dayKey(from)
      const b = dayKey(addDays(from, 6))
      const km = list.filter((w) => w.date >= a && w.date <= b).reduce((s, w) => s + (w.distanceKm ?? 0), 0)
      return { date: a, value: Math.round(kmToDisplay(km, dist) * 10) / 10, label: `Week of ${format(from, 'MMM d')}` }
    })
  }, [list, dist])

  const trend = useMemo(() => {
    const from = dayKey(addDays(new Date(), -(rangeDays(period) - 1)))
    return [...list]
      .filter((w) => w.date >= from)
      .reverse()
      .map((w) => {
        const v = metric === 'pace' ? paceSec(w.durationMin, w.distanceKm, dist) : metric === 'hr' ? w.avgHr ?? null : w.distanceKm ? kmToDisplay(w.distanceKm, dist) : null
        return { date: w.date, value: v as number, label: `${w.activity ?? 'Cardio'} · ${formatDuration(w.durationMin)}` }
      })
      .filter((p) => p.value != null && isFinite(p.value))
  }, [list, period, metric, dist])

  if (!all) return null

  return (
    <>
      <PageHeader
        title="Cardio"
        subtitle="Running, walking, cycling and anything else that gets your heart rate up"
        action={
          <Button variant="primary" onClick={() => setEditing('new')}>
            <Plus /> Log cardio
          </Button>
        }
      />

      {all.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center">
          <Footprints className="mx-auto mb-2 size-6 text-accent-ink" />
          <p className="font-display font-bold">No cardio logged yet</p>
          <Note>Log sessions here. The Apple Health Shortcut sends daily totals (steps, energy, exercise minutes), not individual workouts, so log each run or ride here.</Note>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Segmented label="Activity" value={activity} onChange={(a) => (setPicked(true), setActivity(a))} options={['All', ...activities].map((a) => ({ value: a, label: a }))} />
            <Segmented label="Period" value={period} onChange={setPeriod} options={PERIODS} />
          </div>

          <Card>
            <CardHeader icon={<BarChart3 />} title={`Last ${PERIODS.find((p) => p.value === period)!.label}`} meta="vs the period before" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
              <Compare label="Sessions" cur={compare.cur.sessions} prev={compare.prev.sessions} fmt={(v) => String(v)} />
              <Compare label="Distance" cur={compare.cur.km} prev={compare.prev.km} fmt={(v) => formatDistance(v, dist)} />
              <Compare label="Time" cur={compare.cur.min} prev={compare.prev.min} fmt={(v) => formatDuration(v)} />
              <Compare label="Avg pace" cur={mixed ? null : compare.cur.pace} prev={mixed ? null : compare.prev.pace} fmt={(v) => formatPace(v, dist)} lowerIsBetter emptyNote={mixed ? 'pick one activity' : undefined} />
              <Compare label="Avg heart rate" cur={compare.cur.hr} prev={compare.prev.hr} fmt={(v) => `${Math.round(v)} bpm`} neutral />
            </div>
          </Card>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader title="Trend by session" />
              <div className="mb-3">
                <Segmented
                  label="Metric"
                  value={metric}
                  onChange={setMetric}
                  options={[
                    { value: 'pace', label: 'Pace' },
                    { value: 'hr', label: 'Avg HR' },
                    { value: 'distance', label: 'Distance' },
                  ]}
                />
              </div>
              {metric === 'pace' && mixed ? (
                <Note>Pace only compares within one activity. Choose Running, Cycling or another activity above.</Note>
              ) : trend.length ? (
                <TrendLine
                  data={trend}
                  name={metric === 'pace' ? 'Pace' : metric === 'hr' ? 'Avg HR' : 'Distance'}
                  invert={metric === 'pace'}
                  format={(v) => (metric === 'pace' ? formatPace(v, dist).replace(` /${dist}`, '') : metric === 'hr' ? `${Math.round(v)}` : `${v.toFixed(1)}`)}
                />
              ) : (
                <Note>{metric === 'hr' ? 'No heart-rate data in this period. Add average HR when logging, or it will come from Apple Watch.' : 'No sessions with distance in this period.'}</Note>
              )}
              {metric === 'pace' && !mixed && trend.length > 0 && <p className="mt-2 text-[11px] text-text-2">Faster pace plots higher. Units: min per {dist}.</p>}
            </Card>
            <Card>
              <CardHeader title="Weekly distance" meta="last 12 weeks" />
              <Bars data={weekly} name="Distance" format={(v) => `${v}`} xFormat={(d) => format(parseDay(d), 'MMM d')} />
              <p className="mt-2 text-[11px] text-text-2">In {dist}, weeks starting Monday.</p>
            </Card>
          </div>

          <Card className="!p-0">
            <h2 className="border-b border-line px-4 py-3 font-display text-[15px] font-bold">Sessions</h2>
            <ul className="divide-y divide-line">
              {list.map((w) => (
                <li
                  key={w.id}
                  id={`cardio-${w.id}`}
                  className={cx('flex items-start gap-3 px-4 py-3', hash === `#${w.id}` && 'bg-accent-soft')}
                >
                  <div className="w-14 shrink-0 text-xs text-text-2">
                    <div className="font-semibold text-text">{format(parseDay(w.date), 'MMM d')}</div>
                    {format(parseDay(w.date), 'EEE')}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold">{w.activity ?? w.name}</span>
                      <SourceBadge source={w.source} />
                    </div>
                    <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs text-text-2 tabular">
                      <span>{formatDistance(w.distanceKm, dist)}</span>
                      <span>{formatDuration(w.durationMin)}</span>
                      <span>{formatPace(paceSec(w.durationMin, w.distanceKm, dist), dist)}</span>
                      {w.avgHr ? <span>{Math.round(w.avgHr)} bpm</span> : null}
                      {w.energyKcal ? <span>{Math.round(w.energyKcal)} kcal</span> : null}
                    </div>
                    {w.notes && <p className="mt-1 text-sm text-text-2">{w.notes}</p>}
                  </div>
                  <IconButton label="Edit session" onClick={() => setEditing(w)}>
                    <Pencil />
                  </IconButton>
                </li>
              ))}
              {!list.length && <li className="px-4 py-6 text-center text-sm text-text-2">No {activity} sessions yet.</li>}
            </ul>
          </Card>
        </div>
      )}
      <CardioSheet settings={settings} existing={editing === 'new' ? undefined : editing ?? undefined} open={!!editing} onClose={() => setEditing(null)} />
    </>
  )
}

function Compare({
  label,
  cur,
  prev,
  fmt,
  lowerIsBetter,
  neutral,
  emptyNote,
}: {
  label: string
  cur: number | null
  prev: number | null
  fmt: (v: number) => string
  lowerIsBetter?: boolean
  neutral?: boolean
  emptyNote?: string
}) {
  const has = cur != null && prev != null && prev !== 0
  const pct = has ? ((cur! - prev!) / prev!) * 100 : null
  const up = pct != null && pct > 0.5
  const down = pct != null && pct < -0.5
  const good = neutral ? null : lowerIsBetter ? down : up
  const Icon = up ? ArrowUpRight : down ? ArrowDownRight : Minus
  return (
    <div className="rounded-lg bg-bg-2 px-3 py-2.5">
      <div className="text-[11px] text-text-2">{label}</div>
      <div className="font-display tabular text-lg font-bold">{cur != null && (cur || label === 'Sessions') ? fmt(cur) : '–'}</div>
      <div className={cx('mt-0.5 flex items-center gap-0.5 text-[11px] tabular', good ? 'text-good' : 'text-text-2')}>
        {pct != null ? (
          <>
            <Icon className="size-3" />
            {Math.abs(Math.round(pct))}% vs {fmt(prev!)}
          </>
        ) : (
          emptyNote ?? (cur == null || (!cur && label !== 'Sessions') ? 'no data' : 'no earlier data')
        )}
      </div>
    </div>
  )
}

/* ---------------- Log / edit sheet ---------------- */

export function CardioSheet({ open, onClose, existing, settings }: { open: boolean; onClose: () => void; existing?: Workout; settings: Settings }) {
  const dist = settings.units.distance
  const imported = existing?.source === 'apple_health'
  const [activity, setActivity] = useState('Running')
  const [custom, setCustom] = useState('')
  const [date, setDate] = useState(dayKey())
  const [h, setH] = useState('')
  const [m, setM] = useState('')
  const [s, setS] = useState('')
  const [distance, setDistance] = useState('')
  const [hr, setHr] = useState('')
  const [kcal, setKcal] = useState('')
  const [notes, setNotes] = useState('')

  useEffect(() => {
    if (!open) return
    const min = existing?.durationMin ?? null
    setActivity(existing?.activity ?? 'Running')
    setCustom('')
    setDate(existing?.date ?? dayKey())
    setH(min ? String(Math.floor(min / 60) || '') : '')
    setM(min ? String(Math.floor(min % 60)) : '')
    setS(min ? String(Math.round((min * 60) % 60) || '') : '')
    setDistance(existing?.distanceKm ? String(Math.round(kmToDisplay(existing.distanceKm, dist) * 100) / 100) : '')
    setHr(existing?.avgHr ? String(Math.round(existing.avgHr)) : '')
    setKcal(existing?.energyKcal ? String(Math.round(existing.energyKcal)) : '')
    setNotes(existing?.notes ?? '')
  }, [open, existing, dist])

  const types = [...new Set([...CARDIO_ACTIVITIES, ...settings.cardioActivities, ...(existing?.activity ? [existing.activity] : [])])]
  const durationMin = (parseInt(h) || 0) * 60 + (parseInt(m) || 0) + (parseInt(s) || 0) / 60
  const km = parseFloat(distance) > 0 ? displayToKm(parseFloat(distance), dist) : null
  const chosen = activity === '__custom' ? custom.trim() : activity
  const valid = chosen && durationMin > 0

  const submit = async () => {
    if (!valid) return
    if (activity === '__custom' && !settings.cardioActivities.includes(chosen)) {
      await updateSettings({ cardioActivities: [...settings.cardioActivities, chosen] })
    }
    await save<Workout>('workouts', {
      ...(existing ?? {}),
      id: existing?.id ?? uid(),
      createdAt: existing?.createdAt,
      kind: 'cardio',
      status: 'done',
      name: chosen,
      activity: chosen,
      date,
      startedAt: existing?.startedAt ?? null,
      durationMin: Math.round(durationMin * 100) / 100,
      distanceKm: km,
      avgHr: parseInt(hr) > 0 ? parseInt(hr) : null,
      energyKcal: parseInt(kcal) > 0 ? parseInt(kcal) : null,
      notes: notes.trim(),
      source: existing?.source ?? 'manual',
    })
    onClose()
  }

  const num = 'h-10 w-full rounded-lg border border-line bg-bg-2 px-2 text-center text-sm disabled:opacity-60'
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit cardio session' : 'Log cardio'}
      footer={
        <div className="flex gap-2">
          {existing && (
            <Button
              variant="danger"
              onClick={async () => {
                if (!confirm('Delete this session?')) return
                await remove('workouts', existing.id)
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
        {imported && <p className="rounded-lg bg-accent-soft px-3 py-2 text-xs">Imported from Apple Health. Measurements stay as recorded; you can edit the notes.</p>}
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2">Activity</p>
          <div className="flex flex-wrap gap-1.5">
            {[...types, '__custom'].map((t) => (
              <button
                key={t}
                type="button"
                disabled={imported}
                aria-pressed={activity === t}
                onClick={() => setActivity(t)}
                className={cx('rounded-full border px-3 py-1.5 text-xs font-semibold disabled:opacity-60', activity === t ? 'border-accent bg-accent text-on-accent' : 'border-line text-text-2')}
              >
                {t === '__custom' ? '+ Other' : t}
              </button>
            ))}
          </div>
          {activity === '__custom' && <Input className="mt-2" aria-label="Activity name" placeholder="e.g. Rowing, Hiking, Basketball" value={custom} onChange={(e) => setCustom(e.target.value)} autoFocus />}
        </div>
        <Field label="Date">
          {(id) => <Input id={id} type="date" max={dayKey()} value={date} disabled={imported} onChange={(e) => e.target.value && setDate(e.target.value)} />}
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2">Duration</p>
          <div className="grid grid-cols-3 gap-2">
            <label className="text-[11px] text-text-2">
              <input aria-label="Hours" inputMode="numeric" className={num} placeholder="0" value={h} disabled={imported} onChange={(e) => setH(e.target.value.replace(/\D/g, ''))} />
              hours
            </label>
            <label className="text-[11px] text-text-2">
              <input aria-label="Minutes" inputMode="numeric" className={num} placeholder="0" value={m} disabled={imported} onChange={(e) => setM(e.target.value.replace(/\D/g, ''))} />
              min
            </label>
            <label className="text-[11px] text-text-2">
              <input aria-label="Seconds" inputMode="numeric" className={num} placeholder="0" value={s} disabled={imported} onChange={(e) => setS(e.target.value.replace(/\D/g, ''))} />
              sec
            </label>
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          <Field label={`Distance (${dist})`}>
            {(id) => <Input id={id} inputMode="decimal" placeholder="Optional" value={distance} disabled={imported} onChange={(e) => setDistance(e.target.value.replace(/[^0-9.]/g, ''))} />}
          </Field>
          <Field label="Avg HR">{(id) => <Input id={id} inputMode="numeric" placeholder="bpm" value={hr} disabled={imported} onChange={(e) => setHr(e.target.value.replace(/\D/g, ''))} />}</Field>
          <Field label="Energy">{(id) => <Input id={id} inputMode="numeric" placeholder="kcal" value={kcal} disabled={imported} onChange={(e) => setKcal(e.target.value.replace(/\D/g, ''))} />}</Field>
        </div>
        {durationMin > 0 && km && (
          <p className="text-sm text-text-2">
            Average pace <b className="font-display text-text">{formatPace(paceSec(durationMin, km, dist), dist)}</b>
          </p>
        )}
        <Field label="Notes">{(id) => <TextArea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Route, weather, how it felt…" />}</Field>
      </div>
    </Sheet>
  )
}
