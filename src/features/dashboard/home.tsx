import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowUpRight, ChevronRight, Droplet, Flame, HeartPulse, ListChecks, Moon, Plus, Activity, Footprints, Timer, Zap } from 'lucide-react'
import { Fragment, useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CardioSheet } from '../training/Cardio'
import { formatDistance, formatDuration, isDone, startWorkout, useActiveWorkout } from '../../lib/training'
import { Card, cx } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, lastNDays, weekDays } from '../../lib/dates'
import { mergeSleep } from '../../lib/progress'
import type { Settings, Workout } from '../../lib/types'
import { formatHours, formatVolume, mlToDisplay } from '../../lib/units'

/* =====================================================================
   Today's workout (hero). Every number here comes from logged data:
   - in progress: sets done / sets in the workout
   - otherwise: workouts this week / weekly goal
   ===================================================================== */

export function WorkoutHero({ settings }: { settings: Settings }) {
  const today = dayKey()
  const week = weekDays()
  const navigate = useNavigate()
  const [cardio, setCardio] = useState(false)
  const active = useActiveWorkout()
  const todays = useLiveQuery(() => db.workouts.where('date').equals(today).toArray(), [today])
  const planned = useLiveQuery(async () => (await db.routines.toArray()).find((r) => !r.archived && r.days.includes(new Date().getDay())) ?? null, [])
  const weekCount = useLiveQuery(
    async () => (await db.workouts.where('date').between(week[0], week[6], true, true).toArray()).filter(isDone).length,
    [week[0]],
  )
  if (todays === undefined || planned === undefined) return <Card hero className="min-h-[220px]">{null}</Card>

  const done = todays.filter(isDone)
  const goal = settings.goals.workoutsPerWeek
  const sets = active ? (active.exercises ?? []).flatMap((e) => e.sets) : []
  const setsDone = sets.filter((s) => s.done).length

  let kicker = 'Today’s workout'
  let title: string
  let meta: ReactNode
  let ring: { value: number; max: number; big: string; small: string }
  if (active) {
    kicker = 'In progress'
    title = active.name
    meta = (
      <>
        <Dot>{plural((active.exercises ?? []).length, 'exercise')}</Dot>
        <Dot>
          <Elapsed since={active.startedAt} />
        </Dot>
      </>
    )
    ring = { value: setsDone, max: Math.max(sets.length, 1), big: sets.length ? `${Math.round((setsDone / sets.length) * 100)}` : '0', small: '% sets done' }
  } else {
    title = planned ? planned.name : done.length ? 'Done for today' : 'Free day'
    const plannedSets = planned?.exercises.reduce((n, e) => n + e.sets, 0) ?? 0
    meta = planned ? (
      <>
        <Dot>{plural(planned.exercises.length, 'exercise')}</Dot>
        {plannedSets > 0 && <Dot>{plural(plannedSets, 'set')}</Dot>}
      </>
    ) : (
      <span className="text-text-2">{done.length ? 'Nice work. Rest and recover.' : 'Nothing planned. Train if you feel like it, rest days count too.'}</span>
    )
    ring = { value: weekCount ?? 0, max: Math.max(goal, 1), big: `${weekCount ?? 0}`, small: `of ${goal} this week` }
  }

  return (
    <Card hero className="overflow-hidden">
      <div className="flex items-start gap-4">
        <div className="min-w-0 flex-1">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-2.5 py-1 text-[11px] font-bold uppercase tracking-[0.1em] text-accent-ink">
            <Zap className="size-3.5" /> {kicker}
          </span>
          <h2 className={`mt-3 font-display font-extrabold leading-[1.1] tracking-tight [overflow-wrap:anywhere] ${title.length > 16 ? 'text-[22px]' : 'text-[26px]'}`}>
            {breakable(title)}
          </h2>
          <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[13px]">{meta}</div>
        </div>
        <GlowRing value={ring.value} max={ring.max} size={118} stroke={10} label={active ? 'Sets completed' : 'Workouts this week'}>
          <span className="font-display tabular text-[30px] font-extrabold leading-none">
            {ring.big}
            {active && <span className="text-base text-text-2">%</span>}
          </span>
          <span className="mt-1 max-w-[80px] text-[10px] font-semibold uppercase leading-tight tracking-[0.08em] text-text-2">{active ? 'sets done' : ring.small}</span>
        </GlowRing>
      </div>

      {done.length > 0 && !active && (
        <ul className="mt-4 flex flex-col gap-1.5">
          {done.map((w) => (
            <li key={w.id}>
              <Link to={w.kind === 'strength' ? `/training/workout/${w.id}` : `/training/cardio#${w.id}`} className="flex items-center gap-2 rounded-xl bg-bg-2/70 px-3 py-2 text-sm hover:bg-card-hover">
                <span className="min-w-0 flex-1 truncate font-semibold">{w.kind === 'cardio' ? w.activity ?? w.name : w.name}</span>
                <span className="tabular text-xs text-text-2">{doneMeta(w, settings)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <div className="mt-5 flex items-center gap-2">
        <button
          type="button"
          onClick={async () => navigate(`/training/workout/${active ? active.id : await startWorkout(planned ?? undefined)}`)}
          className="glow flex h-[52px] flex-1 items-center justify-center gap-2.5 rounded-full bg-accent pl-5 pr-2 text-[15px] font-bold text-on-accent transition-transform hover:bg-accent-2 active:scale-[0.98]"
        >
          <span className="flex-1 whitespace-nowrap text-center">{active ? 'Resume workout' : planned ? 'Start workout' : done.length ? 'Start another' : 'Start a workout'}</span>
          <span className="inline-flex size-9 items-center justify-center rounded-full bg-on-accent text-accent max-[359px]:hidden">
            <ArrowUpRight className="size-[18px]" />
          </span>
        </button>
        {!active && (
          <button
            type="button"
            onClick={() => setCardio(true)}
            aria-label="Log cardio"
            title="Log cardio"
            className="surface inline-flex h-[52px] shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-4 text-sm font-semibold hover:border-accent/50"
          >
            <Plus className="size-4" /> Cardio
          </button>
        )}
      </div>
      <CardioSheet open={cardio} onClose={() => setCardio(false)} settings={settings} />
    </Card>
  )
}

function doneMeta(w: Workout, s: Settings) {
  const n = (w.exercises ?? []).length
  if (w.kind === 'cardio') return [w.distanceKm ? formatDistance(w.distanceKm, s.units.distance) : null, formatDuration(w.durationMin)].filter(Boolean).join(' · ')
  return `${n} exercise${n === 1 ? '' : 's'} · ${formatDuration(w.durationMin)}`
}

function Dot({ children }: { children: ReactNode }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-text-2">
      <span className="size-1.5 rounded-full bg-accent" />
      {children}
    </span>
  )
}

function Elapsed({ since }: { since: number | null }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000)
    return () => clearInterval(t)
  }, [])
  if (!since) return null
  return <>{Math.max(0, Math.round((now - since) / 60000))} min so far</>
}

/* ---------- Glowing ring(s) ---------- */

export function GlowRing({
  value,
  max,
  size,
  stroke,
  label,
  color = 'var(--ring-1)',
  children,
}: {
  value: number
  max: number
  size: number
  stroke: number
  label: string
  color?: string
  children?: ReactNode
}) {
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }} role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={max} aria-valuenow={Math.round(value)}>
      <svg width={size} height={size} className="-rotate-90 overflow-visible">
        <Arc size={size} r={(size - stroke) / 2} stroke={stroke} pct={max > 0 ? value / max : 0} color={color} />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

function Arc({ size, r, stroke, pct, color }: { size: number; r: number; stroke: number; pct: number; color: string }) {
  const c = 2 * Math.PI * r
  const p = Math.max(0, Math.min(pct, 1))
  return (
    <>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeOpacity={0.16} strokeWidth={stroke} />
      {p > 0 && (
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - p)}
          className="ring-arc"
          style={{ color, transition: 'stroke-dashoffset 0.7s ease' }}
        />
      )}
    </>
  )
}

/* =====================================================================
   Rings: activity (exercise minutes), water, habits. Today only, real data.
   ===================================================================== */

export function useToday(settings: Settings) {
  const today = dayKey()
  return useLiveQuery(async () => {
    const [health, workouts, water, habits, logs] = await Promise.all([
      db.healthDaily.where('date').equals(today).toArray(),
      db.workouts.where('date').equals(today).toArray(),
      db.water.where('date').equals(today).toArray(),
      db.habits.toArray(),
      db.habitLogs.where('date').equals(today).toArray(),
    ])
    const appleMin = health.find((h) => h.metric === 'exercise_min')?.value ?? null
    const loggedMin = workouts.filter(isDone).reduce((s, w) => s + (w.durationMin ?? 0), 0)
    const active = habits.filter((h) => !h.archived)
    const ids = new Set(active.map((h) => h.id))
    return {
      // Apple Health already counts logged workouts, so take the larger of the two instead of adding.
      exerciseMin: Math.round(Math.max(appleMin ?? 0, loggedMin)),
      exerciseSource: appleMin != null && appleMin >= loggedMin ? 'Apple Health' : loggedMin > 0 ? 'Logged workouts' : null,
      waterMl: water.reduce((s, w) => s + w.ml, 0),
      habitsDone: new Set(logs.filter((l) => l.done && ids.has(l.habitId)).map((l) => l.habitId)).size,
      habitsTotal: active.length,
    }
  }, [today, settings.goals.exerciseMin])
}

export function RingsCard({ settings }: { settings: Settings }) {
  const t = useToday(settings)
  const g = settings.goals
  const unit = settings.units.volume
  const rows = t && [
    { key: 'Activity', icon: <Flame />, color: 'var(--ring-1)', value: t.exerciseMin, max: g.exerciseMin, text: `${t.exerciseMin}/${g.exerciseMin} min` },
    { key: 'Water', icon: <Droplet />, color: 'var(--ring-2)', value: t.waterMl, max: g.waterMl, text: `${mlToDisplay(t.waterMl, unit)}/${formatVolume(g.waterMl, unit)}` },
    { key: 'Habits', icon: <ListChecks />, color: 'var(--ring-3)', value: t.habitsDone, max: t.habitsTotal, text: t.habitsTotal ? `${t.habitsDone}/${t.habitsTotal} done` : 'None set up' },
  ]
  const size = 136
  const stroke = 13
  const gap = 3
  return (
    <Card>
      <div className="mb-3 flex items-center">
        <h2 className="font-display text-[15px] font-bold tracking-tight">Rings</h2>
        <span className="ml-2 text-xs text-text-2">Today</span>
      </div>
      {rows && (
        <div className="flex items-center gap-5">
          <div className="relative shrink-0" style={{ width: size, height: size }} role="img" aria-label={rows.map((r) => `${r.key} ${r.text}`).join(', ')}>
            <svg width={size} height={size} className="-rotate-90 overflow-visible">
              {rows.map((r, i) => (
                <Arc key={r.key} size={size} r={(size - stroke) / 2 - i * (stroke + gap)} stroke={stroke} pct={r.max > 0 ? r.value / r.max : 0} color={r.color} />
              ))}
            </svg>
          </div>
          <ul className="flex min-w-0 flex-1 flex-col gap-3">
            {rows.map((r) => (
              <li key={r.key}>
                <div className="label-caps flex items-center gap-1.5 !tracking-[0.1em]" style={{ color: r.color }}>
                  <span className="[&_svg]:size-3.5">{r.icon}</span>
                  {r.key}
                </div>
                <div className="font-display tabular text-lg font-extrabold leading-tight">{r.text}</div>
              </li>
            ))}
          </ul>
        </div>
      )}
      {t?.exerciseSource && <p className="mt-3 text-[11px] text-text-2">Activity minutes from {t.exerciseSource}.</p>}
    </Card>
  )
}

/* =====================================================================
   Live stats: today's Apple Health numbers (and last night's sleep),
   each compared with its own average over the previous 7 days.
   ===================================================================== */

interface Tile {
  key: string
  label: string
  icon: ReactNode
  tone: string
  value: number | null
  avg: number | null
  fmt: (n: number) => string
  unit: string
  /** Show the change vs average as a plain number of units instead of a percent. */
  absolute?: boolean
}

export function LiveStats() {
  const today = dayKey()
  const tiles = useLiveQuery(async () => {
    const days = lastNDays(8) // previous 7 + today
    const [health, sleep] = await Promise.all([
      db.healthDaily.where('date').between(days[0], days[7], true, true).toArray(),
      db.sleep.where('date').between(days[0], days[7], true, true).toArray(),
    ])
    const prev = days.slice(0, 7)
    const metric = (m: string): [number | null, number | null] => {
      const rows = health.filter((h) => h.metric === m)
      const cur = rows.find((h) => h.date === today)?.value ?? null
      const past = rows.filter((h) => prev.includes(h.date)).map((h) => h.value)
      return [cur, past.length >= 3 ? past.reduce((a, b) => a + b, 0) / past.length : null]
    }
    const nights = mergeSleep(sleep, health.filter((h) => h.metric === 'sleep_hours'))
    const lastNight = nights.find((n) => n.date === today)?.hours ?? null
    const pastNights = nights.filter((n) => prev.includes(n.date)).map((n) => n.hours)
    const round = (n: number) => Math.round(n).toLocaleString()
    const list: Tile[] = [
      { key: 'kcal', label: 'Active energy', icon: <Flame />, tone: 'var(--ring-1)', ...pair(metric('active_kcal')), fmt: round, unit: 'kcal' },
      { key: 'hr', label: 'Resting HR', icon: <HeartPulse />, tone: '#ff6b8b', ...pair(metric('resting_hr')), fmt: round, unit: 'bpm', absolute: true },
      { key: 'steps', label: 'Steps', icon: <Footprints />, tone: 'var(--ring-2)', ...pair(metric('steps')), fmt: round, unit: '' },
      { key: 'exercise', label: 'Exercise', icon: <Timer />, tone: 'var(--ring-1)', ...pair(metric('exercise_min')), fmt: round, unit: 'min' },
      { key: 'sleep', label: 'Sleep', icon: <Moon />, tone: 'var(--ring-3)', value: lastNight, avg: pastNights.length >= 3 ? pastNights.reduce((a, b) => a + b, 0) / pastNights.length : null, fmt: formatHours, unit: '' },
      { key: 'hrv', label: 'HRV', icon: <Activity />, tone: 'var(--ring-3)', ...pair(metric('hrv_ms')), fmt: round, unit: 'ms', absolute: true },
    ]
    return list
  }, [today])
  const any = tiles?.some((t) => t.value != null)

  return (
    <section aria-labelledby="live-stats" className="animate-rise">
      <div className="mb-2.5 flex items-baseline px-0.5">
        <h2 id="live-stats" className="font-display text-[17px] font-bold tracking-tight">
          Live stats
        </h2>
        <Link to="/progress" className="ml-auto inline-flex items-center gap-0.5 text-[13px] font-semibold text-text-2 hover:text-text">
          Trends <ChevronRight className="size-4" />
        </Link>
      </div>
      <div tabIndex={0} role="group" aria-label="Today’s stats, scroll sideways for more" className="-mx-4 flex snap-x scroll-px-4 gap-3 overflow-x-auto px-4 pb-1 sm:scroll-px-0 [scrollbar-width:none] sm:mx-0 sm:px-0 [&::-webkit-scrollbar]:hidden">
        {tiles?.map((t) => <StatTile key={t.key} t={t} />)}
      </div>
      {tiles && !any && (
        <p className="mt-2 px-0.5 text-xs text-text-2">
          These fill in from Apple Health.{' '}
          <Link to="/profile#apple-health" className="font-semibold text-accent-ink">
            Connect it
          </Link>
        </p>
      )}
    </section>
  )
}

const pair = ([value, avg]: [number | null, number | null]) => ({ value, avg })

function StatTile({ t }: { t: Tile }) {
  let delta: string | null = null
  if (t.value != null && t.avg != null && t.avg > 0) {
    if (t.absolute) {
      const d = Math.round(t.value - t.avg)
      delta = d === 0 ? 'avg' : `${d > 0 ? '+' : '−'}${Math.abs(d)} vs avg`
    } else {
      const pct = Math.round(((t.value - t.avg) / t.avg) * 100)
      delta = pct === 0 ? 'avg' : `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`
    }
  }
  return (
    <div
      className="surface relative w-[150px] shrink-0 snap-start overflow-hidden rounded-[22px] p-3.5"
      style={{ borderColor: `color-mix(in srgb, ${t.tone} 26%, var(--border))` }}
    >
      <div aria-hidden="true" className="pointer-events-none absolute -right-6 -top-6 size-20 rounded-full opacity-25 blur-2xl" style={{ background: t.tone }} />
      <div className="flex items-start">
        <span className="inline-flex size-8 items-center justify-center rounded-[10px] [&_svg]:size-4" style={{ color: t.tone, background: `color-mix(in srgb, ${t.tone} 16%, transparent)` }}>
          {t.icon}
        </span>
        {delta && (
          <span className="ml-auto text-[11px] font-bold" style={{ color: t.tone }} title="Compared with your average over the previous 7 days">
            {delta}
          </span>
        )}
      </div>
      <div className="label-caps mt-3 !text-[10px]">{t.label}</div>
      <div className={cx('mt-0.5 font-display tabular font-extrabold leading-none tracking-tight', t.value == null ? 'text-2xl text-text-2' : 'text-[26px]')}>
        {t.value == null ? '–' : t.fmt(t.value)}
        {t.value != null && t.unit && <span className="ml-1 text-xs font-semibold text-text-2">{t.unit}</span>}
      </div>
    </div>
  )
}

/** Lets long names like "Chest/Triceps/Shoulders" wrap after each slash instead of running under the ring. */
function breakable(text: string) {
  const parts = text.split('/')
  return parts.map((p, i) => (
    <Fragment key={i}>
      {p}
      {i < parts.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ))
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`
