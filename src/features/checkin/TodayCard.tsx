import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronRight, ClipboardCheck, Sun } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Card, CardHeader, Note } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, weekDays } from '../../lib/dates'
import { doneDatesByHabit, habitStats } from '../../lib/progress'
import { isDone } from '../../lib/training'
import type { Settings } from '../../lib/types'
import { formatVolume } from '../../lib/units'
import { useTodayCheckin } from './Checkin'

/**
 * Dashboard "Today" card: check-in status plus a few highlights computed from the user's own logs.
 * Plain rules, no AI, nothing is shown unless there is real data behind it.
 */
export function TodayCard({ settings }: { settings: Settings }) {
  const today = dayKey()
  const week = weekDays()
  const checkin = useTodayCheckin()
  const lines = useLiveQuery(async () => {
    const out: string[] = []
    const goal = settings.goals.workoutsPerWeek
    const workouts = (await db.workouts.where('date').between(week[0], week[6], true, true).toArray()).filter(isDone).length
    if (goal > 0 && workouts > 0)
      out.push(workouts >= goal ? `Workout goal reached this week: ${workouts} of ${goal}.` : `${workouts} of ${goal} workouts done this week.`)

    const habits = (await db.habits.toArray()).filter((h) => !h.archived)
    if (habits.length) {
      const byHabit = doneDatesByHabit(await db.habitLogs.toArray())
      const best = habits
        .map((h) => ({ name: h.name, streak: habitStats(byHabit.get(h.id) ?? [], h.createdAt, today).current }))
        .sort((a, b) => b.streak - a.streak)[0]
      if (best && best.streak >= 2) out.push(`${best.streak}-day streak on “${best.name}”.`)
    }

    const waterMl = (await db.water.where('date').equals(today).toArray()).reduce((s, w) => s + w.ml, 0)
    if (waterMl > 0) {
      const unit = settings.units.volume
      out.push(
        waterMl >= settings.goals.waterMl
          ? `Water goal reached today (${formatVolume(waterMl, unit)}).`
          : `${formatVolume(waterMl, unit)} of ${formatVolume(settings.goals.waterMl, unit)} water so far today.`,
      )
    }
    return out
  }, [today, week[0], settings.goals.workoutsPerWeek, settings.goals.waterMl, settings.units.volume])

  return (
    <Card>
      <CardHeader
        icon={<Sun />}
        title="Today"
        action={
          <Link to="/progress/reports" className="text-xs font-semibold text-accent-ink">
            Weekly report
          </Link>
        }
      />
      <div className="flex flex-col gap-3">
        <Link
          to="/checkin"
          className="flex items-center gap-3 rounded-lg border border-line bg-bg-2 px-3 py-2.5 hover:border-accent/60"
        >
          <ClipboardCheck className="size-[18px] text-accent-ink" />
          <span className="min-w-0 flex-1 text-sm">
            {checkin ? (
              <>
                <span className="font-semibold">Checked in</span>
                <span className="text-text-2">
                  {' '}
                  · mood {checkin.mood}/5, energy {checkin.energy}/5
                </span>
                {checkin.focus && <span className="block truncate text-xs text-text-2">Focus: {checkin.focus}</span>}
              </>
            ) : (
              <span className="font-semibold">Daily check-in</span>
            )}
          </span>
          <ChevronRight className="size-4 text-text-2" />
        </Link>
        {lines === undefined ? null : lines.length ? (
          <ul className="flex flex-col gap-1.5">
            {lines.map((l) => (
              <li key={l} className="flex gap-2 text-sm">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                {l}
              </li>
            ))}
          </ul>
        ) : (
          <Note>Log a workout, water or a habit and your highlights will show up here.</Note>
        )}
      </div>
    </Card>
  )
}
