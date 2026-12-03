import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { Activity, Bell, CalendarCheck, ChevronRight, Dumbbell, HeartPulse, LineChart, Play, Plus, Salad } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { CardioSheet } from '../training/Cardio'
import { formatDistance, formatDuration, isDone, kgToDisplay, startWorkout, useActiveWorkout } from '../../lib/training'
import { Bar, Button, Card, CardHeader, cx, Note, SourceBadge, Stat } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, parseDay, weekDays } from '../../lib/dates'
import type { Settings } from '../../lib/types'

/* ---------------- Workout ---------------- */

export function WorkoutCard({ settings }: { settings: Settings }) {
  const today = dayKey()
  const week = weekDays()
  const navigate = useNavigate()
  const [cardio, setCardio] = useState(false)
  const todays = useLiveQuery(() => db.workouts.where('date').equals(today).toArray(), [today])
  const active = useActiveWorkout()
  const routines = useLiveQuery(async () => (await db.routines.toArray()).filter((r) => !r.archived && r.days.includes(new Date().getDay())), [])
  const weekCount = useLiveQuery(
    async () => (await db.workouts.where('date').between(week[0], week[6], true, true).toArray()).filter(isDone).length,
    [week[0]],
  )
  const done = todays?.filter(isDone) ?? []
  const planned = routines?.[0]
  return (
    <Card>
      <CardHeader
        icon={<Dumbbell />}
        title="Workout"
        action={
          <Link to="/training" className="text-xs font-semibold text-accent-ink">
            Training
          </Link>
        }
      />
      {active ? (
        <Link to={`/training/workout/${active.id}`} className="flex items-center gap-3 rounded-lg border border-accent bg-accent-soft px-3 py-2.5">
          <span className="size-2 rounded-full bg-accent" />
          <span className="flex-1 text-sm font-semibold">{active.name} in progress</span>
          <span className="text-xs font-semibold text-accent-ink">Resume</span>
        </Link>
      ) : done.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {done.map((w) => (
            <li key={w.id}>
              <Link
                to={w.kind === 'strength' ? `/training/workout/${w.id}` : `/training/cardio#${w.id}`}
                className="flex items-center gap-2 rounded-lg bg-bg-2 px-3 py-2 hover:bg-card-hover"
              >
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold">{w.kind === 'cardio' ? w.activity ?? w.name : w.name}</span>
                  <span className="block text-xs text-text-2">
                    {w.kind === 'cardio' ? formatDistance(w.distanceKm, settings.units.distance) : `${(w.exercises ?? []).length} exercise${(w.exercises ?? []).length === 1 ? "" : "s"}`} · {formatDuration(w.durationMin)}
                  </span>
                </span>
                <SourceBadge source={w.source} />
              </Link>
            </li>
          ))}
        </ul>
      ) : (
        <Note>{planned ? `${planned.name} is planned for today.` : 'Nothing logged yet today. Rest days count too.'}</Note>
      )}
      {!active && (
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" variant={done.length ? 'secondary' : 'primary'} onClick={async () => navigate(`/training/workout/${await startWorkout(planned)}`)}>
            <Play /> {planned ? `Start ${planned.name}` : 'Start workout'}
          </Button>
          <Button size="sm" onClick={() => setCardio(true)}>
            <Plus /> Log cardio
          </Button>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <div className="mb-1.5 flex justify-between text-xs">
          <span className="text-text-2">This week</span>
          <span className="tabular font-semibold">
            {weekCount ?? 0} <span className="text-text-2">/ {settings.goals.workoutsPerWeek} planned</span>
          </span>
        </div>
        <Bar value={weekCount ?? 0} max={settings.goals.workoutsPerWeek} label="Workouts this week" />
      </div>
      <CardioSheet open={cardio} onClose={() => setCardio(false)} settings={settings} />
    </Card>
  )
}

/* ---------------- Nutrition ---------------- */

export function NutritionCard({ settings }: { settings: Settings }) {
  const today = dayKey()
  const entries = useLiveQuery(() => db.food.where('date').equals(today).toArray(), [today])
  const g = settings.goals
  const sum = (k: 'calories' | 'proteinG' | 'carbsG' | 'fatG') => entries?.reduce((s, e) => s + (e[k] || 0), 0) ?? 0
  const fiber = entries?.reduce((s, e) => s + (e.fiberG || 0), 0) ?? 0
  const macros = [
    { label: 'Protein', v: sum('proteinG'), goal: g.proteinG },
    { label: 'Carbs', v: sum('carbsG'), goal: g.carbsG },
    { label: 'Fat', v: sum('fatG'), goal: g.fatG },
    { label: 'Fiber', v: fiber, goal: g.fiberG },
  ]
  const kcal = sum('calories')
  return (
    <Card>
      <CardHeader
        icon={<Salad />}
        title="Nutrition"
        action={
          <Link to="/nutrition" className="text-xs font-semibold text-accent-ink">
            Log food
          </Link>
        }
      />
      <div className="flex items-end justify-between">
        <Stat value={Math.round(kcal).toLocaleString()} unit="kcal" label={g.calories ? `of ${g.calories.toLocaleString()} target` : 'logged today'} />
      </div>
      {g.calories ? <div className="mt-2"><Bar value={kcal} max={g.calories} label="Calories" /></div> : null}
      <div className="mt-4 grid grid-cols-4 gap-2">
        {macros.map((m) => (
          <div key={m.label}>
            <div className="text-[11px] text-text-2">{m.label}</div>
            <div className="font-display tabular text-base font-bold">
              {Math.round(m.v)}
              <span className="text-xs font-medium text-text-2">{m.goal ? `/${m.goal}` : ''}g</span>
            </div>
            {m.goal ? <div className="mt-1"><Bar value={m.v} max={m.goal} label={m.label} /></div> : null}
          </div>
        ))}
      </div>
      {entries && entries.length === 0 && (
        <p className="mt-3 text-xs text-text-2">
          Nothing logged yet today.{' '}
          <Link to="/nutrition" className="font-semibold text-accent-ink">
            Log food
          </Link>
          {!g.calories && ' · Targets are optional; set your own in Profile → Goals.'}
        </p>
      )}
    </Card>
  )
}

/* ---------------- Apple Health activity ---------------- */

export function ActivityCard() {
  const today = dayKey()
  const metrics = useLiveQuery(() => db.healthDaily.where('date').equals(today).toArray(), [today])
  const get = (m: string) => metrics?.find((x) => x.metric === m)?.value
  if (metrics && metrics.length === 0) {
    return (
      <Card>
        <CardHeader icon={<Activity />} title="Activity" />
        <Note>
          Steps, active energy, exercise minutes and heart data come from Apple Health through your iPhone Shortcut. Nothing is
          estimated here, so this stays empty until today’s numbers arrive.
        </Note>
        <Link to="/profile#apple-health" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent-ink">
          Set up Apple Health <ChevronRight className="size-4" />
        </Link>
      </Card>
    )
  }
  const last = metrics?.reduce((m, x) => Math.max(m, x.updatedAt), 0)
  const tiles = [
    { label: 'Steps', v: get('steps'), fmt: (n: number) => Math.round(n).toLocaleString() },
    { label: 'Active energy', v: get('active_kcal'), fmt: (n: number) => `${Math.round(n)} kcal` },
    { label: 'Exercise', v: get('exercise_min'), fmt: (n: number) => `${Math.round(n)} min` },
    { label: 'Resting HR', v: get('resting_hr'), fmt: (n: number) => `${Math.round(n)} bpm` },
  ]
  const hrv = get('hrv_ms')
  return (
    <Card>
      <CardHeader icon={<Activity />} title="Activity" meta={last ? `Apple Health · ${format(last, 'h:mm a')}` : 'Apple Health'} />
      <div className="grid grid-cols-2 gap-3">
        {tiles.map((t) => (
          <div key={t.label} className="rounded-lg bg-bg-2 px-3 py-2">
            <div className="text-[11px] text-text-2">{t.label}</div>
            <div className="font-display tabular text-lg font-bold">{t.v == null ? '–' : t.fmt(t.v)}</div>
          </div>
        ))}
      </div>
      {hrv != null && <p className="mt-3 text-xs text-text-2">HRV {Math.round(hrv)} ms today</p>}
    </Card>
  )
}

export function HealthStatusCard() {
  const last = useLiveQuery(() => db.healthDaily.orderBy('updatedAt').last(), [])
  return (
    <Card>
      <CardHeader icon={<HeartPulse />} title="Apple Health" />
      <div className="flex items-center gap-2">
        <span className={cx('size-2 rounded-full', last ? 'bg-good' : 'bg-text-2/50')} />
        <span className="text-sm font-semibold">{last ? 'Connected' : 'Not connected'}</span>
      </div>
      <p className="mt-2 text-sm text-text-2">
        {last
          ? `Last data ${format(last.updatedAt, 'MMM d, h:mm a')}, via your iPhone Shortcut.`
          : 'Connect with an iPhone Shortcut that sends your daily steps, energy, exercise and heart data. No Mac needed.'}
      </p>
      <Link to="/profile#apple-health" className="mt-3 inline-flex items-center gap-1 text-sm font-semibold text-accent-ink">
        {last ? 'Connection details' : 'Set up Apple Health'} <ChevronRight className="size-4" />
      </Link>
    </Card>
  )
}

/* ---------------- Weekly consistency ---------------- */

export function ConsistencyCard({ settings }: { settings: Settings }) {
  const days = weekDays()
  const today = dayKey()
  const data = useLiveQuery(async () => {
    const [workouts, water, logs, habits] = await Promise.all([
      db.workouts.where('date').between(days[0], days[6], true, true).toArray(),
      db.water.where('date').between(days[0], days[6], true, true).toArray(),
      db.habitLogs.where('date').between(days[0], days[6], true, true).toArray(),
      db.habits.toArray(),
    ])
    const active = new Set(habits.filter((h) => !h.archived).map((h) => h.id))
    return days.map((d) => {
      const waterMl = water.filter((w) => w.date === d).reduce((s, w) => s + w.ml, 0)
      const done = logs.filter((l) => l.date === d && l.done && active.has(l.habitId)).length
      return {
        date: d,
        trained: workouts.some((w) => w.date === d && isDone(w)),
        water: waterMl >= settings.goals.waterMl,
        habits: active.size ? done / active.size : null,
      }
    })
  }, [days[0], settings.goals.waterMl])

  const rows: { label: string; key: 'trained' | 'water' | 'habits' }[] = [
    { label: 'Training', key: 'trained' },
    { label: 'Water goal', key: 'water' },
    { label: 'Habits', key: 'habits' },
  ]
  const trained = data?.filter((d) => d.trained).length ?? 0
  const watered = data?.filter((d) => d.water).length ?? 0

  return (
    <Card>
      <CardHeader icon={<CalendarCheck />} title="This week" />
      <div className="grid grid-cols-[72px_repeat(7,1fr)] items-center gap-x-1.5 gap-y-2">
        <span />
        {days.map((d) => (
          <span key={d} className={cx('text-center text-[11px] font-semibold', d === today ? 'text-accent-ink' : 'text-text-2')}>
            {format(parseDay(d), 'EEEEE')}
          </span>
        ))}
        {rows.map((r) => (
          <Row key={r.key} label={r.label} cells={data?.map((d) => ({ date: d.date, v: d[r.key] })) ?? []} today={today} />
        ))}
      </div>
      <p className="mt-3 border-t border-line pt-3 text-xs text-text-2">
        <b className="text-text">{trained}</b> training day{trained === 1 ? '' : 's'} · water goal met{' '}
        <b className="text-text">{watered}</b>×. Every check here is progress.
      </p>
    </Card>
  )
}

function Row({ label, cells, today }: { label: string; cells: { date: string; v: boolean | number | null }[]; today: string }) {
  return (
    <>
      <span className="text-xs text-text-2">{label}</span>
      {cells.map((c) => {
        const future = c.date > today
        const level = typeof c.v === 'number' ? c.v : c.v ? 1 : 0
        return (
          <span
            key={c.date}
            title={`${format(parseDay(c.date), 'EEE d')}: ${typeof c.v === 'number' ? `${Math.round(c.v * 100)}% of habits` : c.v ? 'yes' : '—'}`}
            className={cx('mx-auto h-6 w-full max-w-8 rounded-[5px]', future ? 'border border-dashed border-line' : level === 0 && 'bg-track')}
            style={!future && level > 0 ? { background: 'var(--accent)', opacity: 0.35 + level * 0.65 } : undefined}
          />
        )
      })}
    </>
  )
}

/* ---------------- Reminders ---------------- */

export function RemindersCard({ settings }: { settings: Settings }) {
  const now = new Date()
  const hhmm = format(now, 'HH:mm')
  const pushOn = useLiveQuery(async () => !!(await db.meta.get('pushEnabled')), [])
  const upcoming = settings.reminders
    .filter((r) => r.enabled && r.days.includes(now.getDay()) && r.time >= hhmm)
    .sort((a, b) => a.time.localeCompare(b.time))
  return (
    <Card>
      <CardHeader
        icon={<Bell />}
        title="Reminders"
        action={
          <Link to="/profile#reminders" className="text-xs font-semibold text-accent-ink">
            Edit
          </Link>
        }
      />
      {upcoming.length ? (
        <ul className="flex flex-col divide-y divide-line">
          {upcoming.slice(0, 4).map((r) => (
            <li key={r.id} className="flex items-center gap-3 py-2">
              <span className="w-16 font-display tabular text-sm font-bold">
                {format(new Date(`2000-01-01T${r.time}`), 'h:mm a')}
              </span>
              <span className="text-sm">{r.label}</span>
            </li>
          ))}
        </ul>
      ) : (
        <Note>{settings.reminders.length ? 'Nothing else scheduled for today.' : 'No reminders set up yet.'}</Note>
      )}
      {pushOn !== undefined && (
        <p className="mt-3 text-[11px] text-text-2">
          {pushOn ? (
            'Notifications are on for this device (they also show on a paired Apple Watch).'
          ) : (
            <>
              Want these on your phone?{' '}
              <Link to="/profile#reminders" className="font-semibold text-accent-ink">
                Turn on notifications
              </Link>
            </>
          )}
        </p>
      )}
    </Card>
  )
}


/* ---------------- Progress ---------------- */

export function ProgressCard({ settings }: { settings: Settings }) {
  const w = settings.units.weight
  const data = useLiveQuery(async () => {
    const body = (await db.body.orderBy('date').toArray()).filter((b) => b.weightKg != null)
    const lastPhoto = await db.photos.orderBy('date').last()
    const photos = await db.photos.count()
    return { body, lastPhoto, photos }
  }, [])
  if (!data) return <Card className="min-h-40">{null}</Card>
  const last = data.body[data.body.length - 1]
  const monthAgo = dayKey(new Date(Date.now() - 30 * 86400000))
  const base = data.body.find((b) => b.date >= monthAgo && b.id !== last?.id)
  const change = last && base ? kgToDisplay(last.weightKg!, w) - kgToDisplay(base.weightKg!, w) : null

  return (
    <Card>
      <CardHeader
        icon={<LineChart />}
        title="Progress"
        action={
          <Link to="/progress" className="text-xs font-semibold text-accent-ink">
            Trends <ChevronRight className="inline size-3.5" />
          </Link>
        }
      />
      {last || data.photos ? (
        <div className="flex flex-col gap-3">
          {last && (
            <Stat
              value={kgToDisplay(last.weightKg!, w)}
              unit={w}
              label={`Weight on ${format(parseDay(last.date), 'MMM d')}${change != null ? ` · ${change > 0 ? '+' : ''}${Math.round(change * 10) / 10} ${w} over the last month` : ''}`}
            />
          )}
          <p className="text-xs text-text-2">
            {data.photos ? `${data.photos} progress photo${data.photos === 1 ? '' : 's'} · last on ${format(parseDay(data.lastPhoto!.date), 'MMM d')}` : 'No progress photos yet.'}
          </p>
        </div>
      ) : (
        <div className="flex flex-col items-start gap-3">
          <Note>Body check-ins and progress photos are optional. Your training, sleep and habit trends are on the Progress page.</Note>
          <Link to="/progress/body" className="text-sm font-semibold text-accent-ink">
            Log a body check-in →
          </Link>
        </div>
      )}
    </Card>
  )
}
