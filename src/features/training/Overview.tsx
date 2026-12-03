import { format, formatDistanceToNowStrict } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, Dumbbell, Play, Plus, Route, Trophy } from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
import { Button, Card, CardHeader, cx, Note, Stat } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, parseDay, weekDays } from '../../lib/dates'
import type { Settings } from '../../lib/types'
import {
  doneSets,
  formatDistance,
  formatDuration,
  formatWeight,
  isDone,
  prsIn,
  startWorkout,
  strengthHistory,
  UNKNOWN_EXERCISE,
  useActiveWorkout,
  useExercises,
  volumeKg,
} from '../../lib/training'
import { StrengthProgress } from './StrengthProgress'
import { TrainingCalendar } from './TrainingCalendar'

export function TrainingOverview({ settings }: { settings: Settings }) {
  const navigate = useNavigate()
  const active = useActiveWorkout()
  const ex = useExercises()
  const routines = useLiveQuery(async () => (await db.routines.orderBy('order').toArray()).filter((r) => !r.archived), [])
  const week = weekDays()
  const stats = useLiveQuery(async () => {
    const ws = (await db.workouts.where('date').between(week[0], week[6], true, true).toArray()).filter(isDone)
    const strength = ws.filter((w) => w.kind === 'strength')
    const cardio = ws.filter((w) => w.kind === 'cardio')
    return {
      sessions: ws.length,
      volume: strength.reduce((s, w) => s + (w.exercises ?? []).reduce((a, e) => a + volumeKg(e), 0), 0),
      sets: strength.reduce((s, w) => s + (w.exercises ?? []).reduce((a, e) => a + doneSets(e).length, 0), 0),
      cardioKm: cardio.reduce((s, w) => s + (w.distanceKm ?? 0), 0),
    }
  }, [week[0]])
  const recent = useLiveQuery(async () => (await db.workouts.orderBy('date').reverse().limit(12).toArray()).filter(isDone).slice(0, 6), [])
  const recentPrs = useLiveQuery(async () => {
    const history = await strengthHistory()
    const cutoff = dayKey(new Date(Date.now() - 30 * 86400000))
    return history
      .filter((w) => w.date >= cutoff)
      .flatMap((w) => prsIn(w, history).map((p) => ({ ...p, date: w.date, workoutId: w.id })))
      .reverse()
      .slice(0, 6)
  }, [])

  const todayDow = new Date().getDay()
  const unit = settings.units.weight

  const start = async (routineId?: string) => {
    const r = routineId ? routines?.find((x) => x.id === routineId) : undefined
    navigate(`/training/workout/${await startWorkout(r)}`)
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Training</h1>
      {active && (
        <Link
          to={`/training/workout/${active.id}`}
          className="flex items-center gap-3 rounded-xl border border-accent bg-accent-soft px-4 py-3 animate-rise"
        >
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-accent opacity-60" />
            <span className="relative inline-flex size-2.5 rounded-full bg-accent" />
          </span>
          <span className="min-w-0 flex-1">
            <span className="block font-display font-bold">{active.name} in progress</span>
            <span className="text-xs text-text-2">Started {active.startedAt ? formatDistanceToNowStrict(active.startedAt, { addSuffix: true }) : ''}</span>
          </span>
          <span className="text-sm font-semibold text-accent-ink">Resume</span>
          <ChevronRight className="size-4 text-accent-ink" />
        </Link>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader icon={<Play />} title="Start a workout" />
          <div className="grid gap-2 sm:grid-cols-2">
            {routines?.map((r) => {
              const today = r.days.includes(todayDow)
              return (
                <button
                  key={r.id}
                  type="button"
                  disabled={!!active}
                  onClick={() => start(r.id)}
                  className={cx(
                    'flex items-center gap-3 rounded-lg border px-3 py-3 text-left transition-colors disabled:opacity-40',
                    today ? 'border-accent/60 bg-accent-soft' : 'border-line bg-bg-2 hover:border-accent/50',
                  )}
                >
                  <Dumbbell className="size-5 shrink-0 text-accent-ink" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold">{r.name}</span>
                    <span className="block truncate text-xs text-text-2">
                      {today ? 'Planned for today · ' : ''}
                      {r.exercises.length} exercise{r.exercises.length === 1 ? '' : 's'}
                    </span>
                  </span>
                </button>
              )
            })}
            <button
              type="button"
              disabled={!!active}
              onClick={() => start()}
              className="flex items-center gap-3 rounded-lg border border-dashed border-line px-3 py-3 text-left hover:border-accent/50 disabled:opacity-40"
            >
              <Plus className="size-5 shrink-0 text-text-2" />
              <span>
                <span className="block text-sm font-semibold">Empty workout</span>
                <span className="block text-xs text-text-2">Add exercises as you go</span>
              </span>
            </button>
          </div>
          {routines && !routines.length && (
            <p className="mt-3 text-xs text-text-2">
              Tip: <Link to="/training/routines" className="font-semibold text-accent-ink">build a routine</Link> once and start it with one tap next time.
            </p>
          )}
          {active && <p className="mt-3 text-xs text-text-2">Finish or discard the workout in progress to start another.</p>}
        </Card>

        <Card>
          <CardHeader icon={<Route />} title="This week" />
          <div className="grid grid-cols-2 gap-4">
            <Stat value={stats?.sessions ?? 0} unit={`/ ${settings.goals.workoutsPerWeek}`} label="Sessions" />
            <Stat value={stats?.sets ?? 0} label="Working sets" />
            <Stat value={stats?.volume ? formatWeight(stats.volume, unit).replace(` ${unit}`, '') : 0} unit={unit} label="Volume lifted" />
            <Stat value={stats?.cardioKm ? formatDistance(stats.cardioKm, settings.units.distance).split(' ')[0] : 0} unit={settings.units.distance} label="Cardio distance" />
          </div>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <StrengthProgress />
        <TrainingCalendar />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader
            icon={<Dumbbell />}
            title="Recent sessions"
            action={
              <Link to="/training/history" className="text-xs font-semibold text-accent-ink">
                All history
              </Link>
            }
          />
          {recent?.length ? (
            <ul className="divide-y divide-line">
              {recent.map((w) => (
                <li key={w.id}>
                  <Link
                    to={w.kind === 'strength' ? `/training/workout/${w.id}` : `/training/cardio#${w.id}`}
                    className="flex items-center gap-3 py-2.5 hover:text-accent-ink"
                  >
                    <span className="w-12 shrink-0 text-xs text-text-2">{format(parseDay(w.date), 'MMM d')}</span>
                    <span className="min-w-0 flex-1 truncate text-sm font-semibold">{w.kind === 'cardio' ? w.activity ?? w.name : w.name}</span>
                    <span className="text-xs text-text-2">
                      {w.kind === 'cardio' ? formatDistance(w.distanceKm, settings.units.distance) : `${(w.exercises ?? []).length} ex`} · {formatDuration(w.durationMin)}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <Note>Nothing logged yet. Your sessions will be listed here.</Note>
          )}
        </Card>
        <Card>
          <CardHeader icon={<Trophy />} title="Personal records" meta="last 30 days" />
          {recentPrs?.length && ex ? (
            <ul className="divide-y divide-line">
              {recentPrs.map((p) => (
                <li key={p.workoutId + p.exerciseId + p.kind} className="flex items-center gap-3 py-2.5">
                  <span className="w-12 shrink-0 text-xs text-text-2">{format(parseDay(p.date), 'MMM d')}</span>
                  <Link to={`/training/exercise/${p.exerciseId}`} className="min-w-0 flex-1 truncate text-sm font-semibold hover:text-accent-ink">
                    {(ex.byId.get(p.exerciseId) ?? UNKNOWN_EXERCISE(p.exerciseId)).name}
                  </Link>
                  <span className="text-xs font-semibold tabular">
                    {p.kind === 'reps' ? `${p.value} reps` : formatWeight(p.value, unit)}
                    <span className="ml-1 font-normal text-text-2">{p.kind === 'e1rm' ? 'est. 1RM' : p.kind === 'weight' ? 'top set' : ''}</span>
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Note>Records appear when you beat a previous best. Your first session of each exercise sets the baseline.</Note>
          )}
        </Card>
      </div>
      {!routines?.length && !recent?.length && (
        <div className="flex justify-center pt-2">
          <Button variant="primary" onClick={() => start()} disabled={!!active}>
            <Play /> Start your first workout
          </Button>
        </div>
      )}
    </div>
  )
}
