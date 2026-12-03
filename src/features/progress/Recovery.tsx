import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, BatteryCharging, HeartPulse, Moon, Pencil, Plus } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, CardHeader, IconButton, Note, PageHeader, Segmented, SourceBadge } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, parseDay, RANGES, rangeStart, type RangeKey } from '../../lib/dates'
import { mergeSleep } from '../../lib/progress'
import { isDone, volumeKg } from '../../lib/training'
import type { Settings } from '../../lib/types'
import { formatHours } from '../../lib/units'
import { SleepSheet } from '../sleep/SleepCard'
import { MultiLine, TrendLine } from '../training/charts'

const q = (h: number) => formatHours(Math.round(h * 4) / 4)

export function RecoveryPage({ settings }: { settings: Settings }) {
  const [range, setRange] = useState<RangeKey>('30d')
  const [sheetDate, setSheetDate] = useState<string | null>(null)
  const data = useLiveQuery(async () => {
    const [sleep, health, workouts] = await Promise.all([
      db.sleep.orderBy('date').toArray(),
      db.healthDaily.where('metric').anyOf('sleep_hours', 'resting_hr', 'hrv_ms').toArray(),
      db.workouts.where('kind').equals('strength').toArray(),
    ])
    return { sleep, health, workouts: workouts.filter(isDone) }
  }, [])
  const existing = useLiveQuery(async () => (sheetDate ? await db.sleep.where('date').equals(sheetDate).first() : undefined), [sheetDate])

  const view = useMemo(() => {
    if (!data) return null
    const from = rangeStart(range)
    const by = (m: string) => data.health.filter((h) => h.metric === m).sort((a, b) => a.date.localeCompare(b.date))
    const allNights = mergeSleep(data.sleep, by('sleep_hours'))
    const nights = allNights.filter((n) => n.date >= from)
    const checkins = data.sleep.filter((s) => s.date >= from && (s.quality != null || s.energy != null || s.soreness != null))
    const rhr = by('resting_hr').filter((h) => h.date >= from)
    const hrv = by('hrv_ms').filter((h) => h.date >= from)

    // Recovery vs training: each strength session's volume compared with your usual for that same workout.
    const sleepOn = new Map(allNights.map((n) => [n.date, n.hours]))
    const vol = data.workouts.map((w) => ({ w, v: (w.exercises ?? []).reduce((s, e) => s + volumeKg(e), 0) })).filter((x) => x.v > 0)
    const byName = new Map<string, number[]>()
    for (const x of vol) (byName.get(x.w.name) ?? byName.set(x.w.name, []).get(x.w.name)!).push(x.v)
    const rel = vol
      .filter((x) => (byName.get(x.w.name)?.length ?? 0) >= 2 && sleepOn.has(x.w.date))
      .map((x) => {
        const list = byName.get(x.w.name)!
        return { rel: x.v / (list.reduce((s, v) => s + v, 0) / list.length), sleep: sleepOn.get(x.w.date)! }
      })
    const goal = settings.goals.sleepHours
    const avg = (xs: number[]) => (xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null)
    const rested = rel.filter((r) => r.sleep >= goal - 0.25).map((r) => r.rel)
    const short = rel.filter((r) => r.sleep < goal - 0.25).map((r) => r.rel)

    return {
      nights,
      avgSleep: avg(nights.map((n) => n.hours)),
      checkins: checkins.map((s) => ({ date: s.date, quality: s.quality, energy: s.energy, soreness: s.soreness })),
      rhr: rhr.map((h) => ({ date: h.date, value: h.value })),
      hrv: hrv.map((h) => ({ date: h.date, value: h.value })),
      compare: { rested: avg(rested), short: avg(short), nRested: rested.length, nShort: short.length, total: rel.length },
      history: [...allNights].reverse().slice(0, 60),
    }
  }, [data, range, settings.goals.sleepHours])

  if (!view) return null
  const { compare } = view
  const pct = (v: number) => `${Math.round(v * 100)}%`

  return (
    <>
      <PageHeader
        title="Recovery"
        subtitle="Sleep, how you feel, and how it lines up with training"
        action={
          <Button variant="primary" onClick={() => setSheetDate(dayKey())}>
            <Plus /> Check-in
          </Button>
        }
      />
      <div className="mb-5 max-w-md">
        <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<Moon />} title="Sleep" meta={view.avgSleep ? `avg ${q(view.avgSleep)}` : undefined} />
          {view.nights.length ? (
            <>
              <TrendLine data={view.nights.map((n) => ({ date: n.date, value: n.hours, label: n.source === 'apple_health' ? 'From Apple Health' : 'Your check-in' }))} name="Sleep" format={(v) => q(v)} />
              <p className="mt-2 text-xs text-text-2">Goal {settings.goals.sleepHours}h. Where you checked in yourself, your number is used.</p>
            </>
          ) : (
            <Note>No sleep logged in this period. Tap Check-in, or send sleep from your Apple Health Shortcut.</Note>
          )}
        </Card>

        <Card>
          <CardHeader icon={<BatteryCharging />} title="How you've felt" meta="1–5" />
          {view.checkins.length ? (
            <MultiLine
              data={view.checkins}
              name="Check-in scores"
              domain={[1, 5]}
              format={(v) => String(Math.round(v))}
              series={[
                { key: 'quality', name: 'Sleep quality', tone: 'accent' },
                { key: 'energy', name: 'Energy', tone: 'text' },
                { key: 'soreness', name: 'Soreness', tone: 'muted', dashed: true },
              ]}
            />
          ) : (
            <Note>Rate sleep quality, energy and soreness in a check-in and they'll chart here.</Note>
          )}
        </Card>

        <Card>
          <CardHeader icon={<HeartPulse />} title="Resting heart rate" meta="bpm · Apple Health" />
          {view.rhr.length ? (
            <TrendLine data={view.rhr} name="Resting HR" format={(v) => String(Math.round(v))} height={170} />
          ) : (
            <Note>
              Comes from your Apple Health Shortcut. <Link to="/profile#apple-health" className="font-semibold text-accent-ink">Set it up</Link>
            </Note>
          )}
        </Card>

        <Card>
          <CardHeader icon={<Activity />} title="Heart rate variability" meta="ms · Apple Health" />
          {view.hrv.length ? (
            <TrendLine data={view.hrv} name="HRV" format={(v) => String(Math.round(v))} height={170} />
          ) : (
            <Note>Comes from your Apple Health Shortcut, when your watch records it.</Note>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader icon={<BatteryCharging />} title="Sleep and your training" />
          {compare.nRested >= 3 && compare.nShort >= 3 ? (
            <>
              <div className="grid grid-cols-2 gap-3">
                <div className="rounded-lg bg-bg-2 p-3">
                  <div className="text-xs text-text-2">After {settings.goals.sleepHours}h+ nights</div>
                  <div className="font-display tabular text-2xl font-extrabold">{pct(compare.rested!)}</div>
                  <div className="text-[11px] text-text-2">{compare.nRested} sessions</div>
                </div>
                <div className="rounded-lg bg-bg-2 p-3">
                  <div className="text-xs text-text-2">After shorter nights</div>
                  <div className="font-display tabular text-2xl font-extrabold">{pct(compare.short!)}</div>
                  <div className="text-[11px] text-text-2">{compare.nShort} sessions</div>
                </div>
              </div>
              <p className="mt-3 text-xs leading-relaxed text-text-2">
                Each strength session's total volume compared with your usual for that same workout (100% = your average). This
                is a pattern in your own logs, not a measure of recovery, and lots of things affect a session.
              </p>
            </>
          ) : (
            <Note>
              Once you have at least 3 strength sessions after nights of {settings.goals.sleepHours}h+ and 3 after shorter
              nights (repeating the same workouts), this compares how your sessions went. So far: {compare.total} session
              {compare.total === 1 ? '' : 's'} with sleep logged the morning of.
            </Note>
          )}
        </Card>

        <Card className="!p-0 lg:col-span-2">
          <h2 className="border-b border-line px-4 py-3 font-display text-[15px] font-bold">Recent nights</h2>
          {view.history.length ? (
            <ul className="divide-y divide-line">
              {view.history.map((n) => (
                <li key={n.date} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="w-24 shrink-0 text-sm font-semibold">{format(parseDay(n.date), 'EEE, MMM d')}</div>
                  <div className="min-w-0 flex-1 text-sm">
                    <span className="font-semibold tabular">{q(n.hours)}</span>
                    {n.log && (n.log.quality != null || n.log.energy != null || n.log.soreness != null) && (
                      <span className="block text-xs text-text-2">
                        quality {n.log.quality ?? '–'} · energy {n.log.energy ?? '–'} · soreness {n.log.soreness ?? '–'}
                      </span>
                    )}
                    {n.log?.notes && <span className="block truncate text-xs text-text-2">{n.log.notes}</span>}
                  </div>
                  <SourceBadge source={n.source} />
                  <IconButton label={`Edit ${n.date}`} onClick={() => setSheetDate(n.date)}>
                    <Pencil />
                  </IconButton>
                </li>
              ))}
            </ul>
          ) : (
            <div className="p-4">
              <Note>No nights logged yet.</Note>
            </div>
          )}
        </Card>
      </div>

      <SleepSheet
        open={sheetDate != null}
        onClose={() => setSheetDate(null)}
        existing={existing}
        date={sheetDate ?? dayKey()}
        onDateChange={setSheetDate}
      />
    </>
  )
}
