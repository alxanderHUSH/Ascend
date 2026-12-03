import { addDays, addMonths, format, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { CalendarDays, ChevronLeft, ChevronRight } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { Card, CardHeader, cx, IconButton } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey } from '../../lib/dates'
import { isDone } from '../../lib/training'

/** Month calendar: completed strength / cardio sessions and planned routine days. */
export function TrainingCalendar() {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const navigate = useNavigate()
  const start = startOfWeek(month, { weekStartsOn: 1 })
  const days = Array.from({ length: 42 }, (_, i) => addDays(start, i))
  const from = dayKey(days[0])
  const to = dayKey(days[41])
  const today = dayKey()

  const data = useLiveQuery(async () => {
    const [workouts, routines] = await Promise.all([
      db.workouts.where('date').between(from, to, true, true).toArray(),
      db.routines.toArray(),
    ])
    return { workouts: workouts.filter(isDone), routines: routines.filter((r) => !r.archived) }
  }, [from, to])

  // Drop the sixth row when the month fits in five weeks.
  const trimmed = isSameMonth(days[35], month) ? days : days.slice(0, 35)

  return (
    <Card>
      <CardHeader
        icon={<CalendarDays />}
        title={format(month, 'MMMM yyyy')}
        action={
          <>
            <IconButton label="Previous month" onClick={() => setMonth((m) => addMonths(m, -1))}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Next month" onClick={() => setMonth((m) => addMonths(m, 1))}>
              <ChevronRight />
            </IconButton>
          </>
        }
      />
      <div className="grid grid-cols-7 gap-1 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="pb-1 text-[11px] font-semibold text-text-2">
            {d}
          </span>
        ))}
        {trimmed.map((d) => {
          const key = dayKey(d)
          const ws = data?.workouts.filter((w) => w.date === key) ?? []
          const strength = ws.filter((w) => w.kind === 'strength')
          const cardio = ws.filter((w) => w.kind === 'cardio')
          const planned = key >= today && !ws.length ? data?.routines.filter((r) => r.days.includes(d.getDay())) ?? [] : []
          const inMonth = isSameMonth(d, month)
          const label = [
            format(d, 'EEEE, MMM d'),
            ...strength.map((w) => `Strength: ${w.name}`),
            ...cardio.map((w) => `Cardio: ${w.activity ?? w.name}`),
            ...planned.map((r) => `Planned: ${r.name}`),
          ].join('\n')
          return (
            <button
              key={key}
              type="button"
              title={label}
              aria-label={label}
              disabled={!ws.length}
              onClick={() => {
                const first = strength[0] ?? cardio[0]
                if (first) navigate(first.kind === 'strength' ? `/training/workout/${first.id}` : `/training/cardio#${first.id}`)
              }}
              className={cx(
                'relative flex aspect-square flex-col items-center justify-center rounded-lg text-xs tabular transition-colors',
                !inMonth && !ws.length && 'opacity-35',
                strength.length ? 'bg-accent font-bold text-on-accent' : cardio.length ? 'bg-accent-soft font-bold text-text' : 'text-text-2',
                planned.length > 0 && 'border border-dashed border-accent/70',
                key === today && !strength.length && 'ring-1 ring-text-2',
                ws.length > 0 && 'hover:opacity-85',
              )}
            >
              {format(d, 'd')}
              {strength.length > 0 && cardio.length > 0 && <span className="absolute bottom-1 size-1 rounded-full bg-on-accent" />}
            </button>
          )
        })}
      </div>
      <div className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-text-2">
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-accent" /> Strength
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded bg-accent-soft ring-1 ring-accent/30" /> Cardio
        </span>
        <span className="flex items-center gap-1.5">
          <span className="size-3 rounded border border-dashed border-accent" /> Planned
        </span>
      </div>
    </Card>
  )
}
