import { useLiveQuery } from 'dexie-react-hooks'
import { Droplets, Dumbbell, Footprints, Moon, Salad, Scale } from 'lucide-react'
import type { ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, CardHeader, Note, PageHeader, Segmented } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, RANGES, type RangeKey } from '../../lib/dates'
import { bucketLabel, bucketOf, bucketsFrom, bucketTick, daysSince, grainFor, mergeSleep, startFor } from '../../lib/progress'
import { formatDistance, isDone, kgToDisplay, kmToDisplay } from '../../lib/training'
import type { Settings } from '../../lib/types'
import { formatHours, formatVolume, mlToDisplay } from '../../lib/units'
import { Bars, TrendLine, type Point } from '../training/charts'
import { StrengthProgress } from '../training/StrengthProgress'

/** Everything the trend page needs, loaded once per range. */
function useTrendData(range: RangeKey) {
  return useLiveQuery(async () => {
    const all = range === 'all'
    const from = all ? '0000-01-01' : startFor(range, null)
    const to = '9999-12-31'
    const [workouts, food, water, sleep, body, apple] = await Promise.all([
      db.workouts.where('date').between(from, to, true, true).toArray(),
      db.food.where('date').between(from, to, true, true).toArray(),
      db.water.where('date').between(from, to, true, true).toArray(),
      db.sleep.where('date').between(from, to, true, true).toArray(),
      db.body.where('date').between(from, to, true, true).toArray(),
      db.healthDaily.where('metric').equals('sleep_hours').filter((h) => h.date >= from).toArray(),
    ])
    const done = workouts.filter(isDone)
    const dates = [...done, ...food, ...water, ...sleep, ...body, ...apple].map((r) => r.date).sort()
    return { workouts: done, food, water, sleep, body, apple, earliest: dates[0] ?? null }
  }, [range])
}

export function TrendsPage({ settings }: { settings: Settings }) {
  const [range, setRange] = useState<RangeKey>('30d')
  const data = useTrendData(range)
  const g = grainFor(range)
  const unit = settings.units

  const view = useMemo(() => {
    if (!data) return null
    const start = startFor(range, data.earliest)
    const today = dayKey()
    const buckets = bucketsFrom(start, g)
    const days = daysSince(start)
    const point = (key: string, value: number): Point => ({ date: key, value, label: bucketLabel(key, g) })
    const inRange = <T extends { date: string }>(rows: T[]) => rows.filter((r) => r.date >= start && r.date <= today)

    // Workouts per bucket.
    const workouts = inRange(data.workouts)
    const wCount = new Map<string, number>()
    for (const w of workouts) wCount.set(bucketOf(w.date, g), (wCount.get(bucketOf(w.date, g)) ?? 0) + 1)
    const trainingDays = new Set(workouts.map((w) => w.date)).size

    // Cardio distance per bucket.
    const cardio = workouts.filter((w) => w.kind === 'cardio')
    const km = new Map<string, number>()
    for (const w of cardio) km.set(bucketOf(w.date, g), (km.get(bucketOf(w.date, g)) ?? 0) + (w.distanceKm ?? 0))
    const totalKm = cardio.reduce((s, w) => s + (w.distanceKm ?? 0), 0)

    // Nutrition: calories per day; consistency = days with anything logged.
    const food = inRange(data.food)
    const kcalByDay = new Map<string, number>()
    for (const f of food) kcalByDay.set(f.date, (kcalByDay.get(f.date) ?? 0) + f.calories)
    const goal = settings.goals.calories
    const nearGoal = goal ? [...kcalByDay.values()].filter((k) => Math.abs(k - goal) <= goal * 0.1).length : null
    const loggedPerBucket = new Map<string, number>()
    for (const d of kcalByDay.keys()) loggedPerBucket.set(bucketOf(d, g), (loggedPerBucket.get(bucketOf(d, g)) ?? 0) + 1)

    // Water: ml per day; goal-met days per bucket.
    const water = inRange(data.water)
    const mlByDay = new Map<string, number>()
    for (const w of water) mlByDay.set(w.date, (mlByDay.get(w.date) ?? 0) + w.ml)
    const metDays = [...mlByDay.entries()].filter(([, ml]) => ml >= settings.goals.waterMl).map(([d]) => d)
    const metPerBucket = new Map<string, number>()
    for (const d of metDays) metPerBucket.set(bucketOf(d, g), (metPerBucket.get(bucketOf(d, g)) ?? 0) + 1)

    // Sleep: one value per night.
    const nights = inRange(mergeSleep(data.sleep, data.apple))
    const sleepAvg = nights.length ? nights.reduce((s, n) => s + n.hours, 0) / nights.length : null

    // Body weight entries.
    const weights = inRange(data.body).filter((b) => b.weightKg != null)
    const fats = inRange(data.body).filter((b) => b.bodyFatPct != null)

    return {
      start,
      days,
      workoutsN: workouts.length,
      trainingDays,
      workoutBars: buckets.map((b) => point(b, wCount.get(b) ?? 0)),
      cardioN: cardio.length,
      totalKm,
      cardioBars: buckets.map((b) => point(b, Math.round(kmToDisplay(km.get(b) ?? 0, unit.distance) * 10) / 10)),
      foodDays: kcalByDay.size,
      nearGoal,
      foodBars:
        g === 'day'
          ? buckets.map((b) => point(b, Math.round(kcalByDay.get(b) ?? 0)))
          : buckets.map((b) => point(b, loggedPerBucket.get(b) ?? 0)),
      waterDays: mlByDay.size,
      waterMet: metDays.length,
      waterBars:
        g === 'day'
          ? buckets.map((b) => point(b, mlToDisplay(mlByDay.get(b) ?? 0, unit.volume)))
          : buckets.map((b) => point(b, metPerBucket.get(b) ?? 0)),
      nights,
      sleepAvg,
      weightPts: weights.map((b) => ({ date: b.date, value: kgToDisplay(b.weightKg!, unit.weight) })),
      fatPts: fats.map((b) => ({ date: b.date, value: b.bodyFatPct! })),
    }
  }, [data, range, g, settings.goals, unit])

  const per = g === 'day' ? 'day' : g

  return (
    <>
      <PageHeader title="Progress" subtitle="Your trends over time, from what you've logged" />
      <div className="mb-5 max-w-md">
        <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />
      </div>
      {!view ? null : (
        <>
          <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            <Tile label="Workouts" value={String(view.workoutsN)} sub={`${view.trainingDays} training day${view.trainingDays === 1 ? '' : 's'}`} />
            <Tile label="Avg sleep" value={view.sleepAvg ? formatHours(Math.round(view.sleepAvg * 4) / 4) : '–'} sub={`${view.nights.length} night${view.nights.length === 1 ? '' : 's'} logged`} />
            <Tile label="Water goal met" value={`${view.waterMet}`} sub={`of ${view.days} day${view.days === 1 ? '' : 's'}`} />
            <Tile label="Food logged" value={`${view.foodDays}`} sub={`of ${view.days} day${view.days === 1 ? '' : 's'}`} />
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <Card>
              <CardHeader icon={<Dumbbell />} title="Workout frequency" meta={`per ${per}`} />
              {view.workoutsN ? (
                <>
                  <Bars data={view.workoutBars} name="Workouts" format={(v) => String(v)} xFormat={(d) => bucketTick(d, g)} />
                  <Foot>
                    {view.workoutsN} workout{view.workoutsN === 1 ? '' : 's'} in this period
                    {g !== 'day' && ` · weekly goal ${settings.goals.workoutsPerWeek}`}.
                  </Foot>
                </>
              ) : (
                <Empty to="/training">No workouts in this period yet.</Empty>
              )}
            </Card>

            <StrengthProgress range={range} />

            <Card>
              <CardHeader icon={<Footprints />} title="Cardio distance" meta={`${unit.distance} per ${per}`} />
              {view.cardioN ? (
                <>
                  <Bars data={view.cardioBars} name="Distance" format={(v) => String(v)} xFormat={(d) => bucketTick(d, g)} />
                  <Foot>
                    {formatDistance(view.totalKm, unit.distance)} across {view.cardioN} session{view.cardioN === 1 ? '' : 's'}.
                  </Foot>
                </>
              ) : (
                <Empty to="/training/cardio">No cardio logged in this period.</Empty>
              )}
            </Card>

            <Card>
              <CardHeader icon={<Moon />} title="Sleep" meta="hours per night" />
              {view.nights.length ? (
                <>
                  <TrendLine data={view.nights.map((n) => ({ date: n.date, value: n.hours, label: n.source === 'apple_health' ? 'From Apple Health' : undefined }))} name="Sleep" format={(v) => formatHours(Math.round(v * 4) / 4)} />
                  <Foot>
                    Average {formatHours(Math.round(view.sleepAvg! * 4) / 4)} · goal {settings.goals.sleepHours}h.
                  </Foot>
                </>
              ) : (
                <Empty to="/progress/recovery">No sleep logged in this period.</Empty>
              )}
            </Card>

            <Card>
              <CardHeader icon={<Salad />} title="Nutrition consistency" meta={g === 'day' ? 'calories per day' : `days logged per ${per}`} />
              {view.foodDays ? (
                <>
                  <Bars data={view.foodBars} name={g === 'day' ? 'Calories' : 'Days logged'} format={(v) => v.toLocaleString()} xFormat={(d) => bucketTick(d, g)} />
                  <Foot>
                    Food logged on {view.foodDays} of {view.days} days
                    {view.nearGoal != null && ` · within 10% of your calorie target on ${view.nearGoal}`}.
                  </Foot>
                </>
              ) : (
                <Empty to="/nutrition">No food logged in this period.</Empty>
              )}
            </Card>

            <Card>
              <CardHeader icon={<Droplets />} title="Hydration" meta={g === 'day' ? `${unit.volume} per day` : `goal days per ${per}`} />
              {view.waterDays ? (
                <>
                  <Bars data={view.waterBars} name={g === 'day' ? 'Water' : 'Goal met'} format={(v) => v.toLocaleString()} xFormat={(d) => bucketTick(d, g)} />
                  <Foot>
                    Goal of {formatVolume(settings.goals.waterMl, unit.volume)} met on {view.waterMet} of {view.days} days.
                  </Foot>
                </>
              ) : (
                <Empty to="/">No water logged in this period.</Empty>
              )}
            </Card>

            <Card>
              <CardHeader icon={<Scale />} title="Body weight" meta={unit.weight} />
              {view.weightPts.length ? (
                <>
                  <TrendLine data={view.weightPts} name="Weight" format={(v) => `${Math.round(v * 10) / 10}`} />
                  {view.weightPts.length >= 2 && (
                    <Foot>
                      {(() => {
                        const d = view.weightPts[view.weightPts.length - 1].value - view.weightPts[0].value
                        return `${d > 0 ? '+' : ''}${Math.round(d * 10) / 10} ${unit.weight} across ${view.weightPts.length} check-ins.`
                      })()}
                    </Foot>
                  )}
                  {view.fatPts.length >= 2 && (
                    <div className="mt-4 border-t border-line pt-3">
                      <p className="mb-1 text-xs font-semibold text-text-2">Body fat estimate (%)</p>
                      <TrendLine data={view.fatPts} name="Body fat" format={(v) => `${Math.round(v * 10) / 10}`} height={150} />
                    </div>
                  )}
                </>
              ) : (
                <Empty to="/progress/body">No body check-ins in this period. Logging them is optional.</Empty>
              )}
            </Card>
          </div>
          <p className="mt-4 text-xs text-text-2">
            Charts only show what you've logged or what your Apple Health Shortcut sent. Gaps just mean nothing was recorded.
          </p>
        </>
      )}
    </>
  )
}

function Tile({ label, value, sub }: { label: string; value: string; sub: string }) {
  return (
    <div className="rounded-xl border border-line bg-card p-3.5">
      <div className="text-xs text-text-2">{label}</div>
      <div className="font-display tabular mt-1 text-2xl font-extrabold leading-none">{value}</div>
      <div className="mt-1 text-[11px] text-text-2">{sub}</div>
    </div>
  )
}

function Foot({ children }: { children: ReactNode }) {
  return <p className="mt-2 text-xs text-text-2">{children}</p>
}

function Empty({ children, to }: { children: ReactNode; to: string }) {
  return (
    <div className="flex flex-col items-start gap-2">
      <Note>{children}</Note>
      <Link to={to} className="text-sm font-semibold text-accent-ink">
        Go log it →
      </Link>
    </div>
  )
}
