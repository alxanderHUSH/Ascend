import { addDays, addMonths, endOfMonth, format, getDay, isSameMonth, startOfMonth, startOfWeek } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { Award, CalendarDays, Check, ChevronLeft, ChevronRight, Flame, LayoutGrid, PartyPopper } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Card, CardHeader, cx, IconButton, Note, PageHeader, Sheet } from '../../components/ui'
import { db } from '../../lib/db'
import { dayKey, parseDay, weekDays } from '../../lib/dates'
import { doneDatesByHabit, habitStats, milestonesFor, type Milestone } from '../../lib/progress'
import type { Habit } from '../../lib/types'
import { HabitsCard, setHabitDone, useHabits } from '../habits/HabitsCard'

export function HabitsPage() {
  const habits = useHabits()
  const logs = useLiveQuery(() => db.habitLogs.toArray(), [])
  const today = dayKey()

  const done = useMemo(() => doneDatesByHabit(logs ?? []), [logs])
  const doneSet = useMemo(() => new Set((logs ?? []).filter((l) => l.done).map((l) => `${l.habitId}_${l.date}`)), [logs])
  const isDoneOn = (h: string, d: string) => doneSet.has(`${h}_${d}`)

  const milestones = useMemo(() => {
    const out: (Milestone & { name: string })[] = []
    for (const h of habits ?? []) for (const m of milestonesFor(h.id, done.get(h.id) ?? [])) out.push({ ...m, name: h.name })
    return out.sort((a, b) => b.date.localeCompare(a.date) || b.n - a.n)
  }, [habits, done])

  if (!habits || !logs) return null
  const recent = milestones.filter((m) => m.date >= dayKey(addDays(new Date(), -6)))

  return (
    <>
      <PageHeader title="Habits" subtitle="Daily check-offs, your week, your month" />
      {recent.length > 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-accent/40 bg-accent-soft p-4">
          <PartyPopper className="mt-0.5 size-5 shrink-0 text-accent-ink" />
          <div>
            <p className="font-display font-bold">Milestone{recent.length === 1 ? '' : 's'} this week</p>
            <ul className="mt-1 text-sm">
              {recent.slice(0, 4).map((m) => (
                <li key={`${m.habitId}${m.kind}${m.n}`}>{milestoneText(m)}</li>
              ))}
            </ul>
          </div>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <HabitsCard />
        {habits.length > 0 && <WeekOverview habits={habits} isDoneOn={isDoneOn} />}
        {habits.length > 0 && <MonthCalendar habits={habits} isDoneOn={isDoneOn} />}
        {habits.length > 0 && (
          <Card>
            <CardHeader icon={<Flame />} title="Consistency" />
            <ul className="flex flex-col gap-3">
              {habits.map((h) => {
                const s = habitStats(done.get(h.id) ?? [], h.createdAt, today)
                return (
                  <li key={h.id}>
                    <div className="flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 truncate text-sm font-semibold">{h.name}</span>
                      <span className="tabular text-xs text-text-2">{Math.round(s.rate30 * 100)}% · last {s.window} day{s.window === 1 ? '' : 's'}</span>
                    </div>
                    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-track">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${s.rate30 * 100}%` }} />
                    </div>
                    <p className="mt-1 text-[11px] text-text-2">
                      {s.current > 0 ? (
                        <>
                          <b className="text-text">{s.current}-day</b> streak ·{' '}
                        </>
                      ) : null}
                      best {s.best} day{s.best === 1 ? '' : 's'} · {s.total} total
                    </p>
                  </li>
                )
              })}
            </ul>
          </Card>
        )}
        {milestones.length > 0 && (
          <Card className="lg:col-span-2">
            <CardHeader icon={<Award />} title="Milestones" meta={String(milestones.length)} />
            <ul className="grid gap-2 sm:grid-cols-2">
              {milestones.slice(0, 12).map((m) => (
                <li key={`${m.habitId}${m.kind}${m.n}`} className="flex items-center gap-3 rounded-lg bg-bg-2 px-3 py-2">
                  <Award className="size-4 shrink-0 text-accent-ink" />
                  <span className="min-w-0 flex-1 text-sm">{milestoneText(m)}</span>
                  <span className="shrink-0 text-[11px] text-text-2">{format(parseDay(m.date), 'MMM d')}</span>
                </li>
              ))}
            </ul>
          </Card>
        )}
      </div>
      <p className="mt-4 text-xs text-text-2">Missed days aren't counted against you. Streaks are just a nice bonus; consistency over weeks matters more.</p>
    </>
  )
}

function milestoneText(m: Milestone & { name: string }) {
  return m.kind === 'streak' ? `${m.n} days in a row: ${m.name}` : `${m.n} total check-offs: ${m.name}`
}

function WeekOverview({ habits, isDoneOn }: { habits: Habit[]; isDoneOn: (h: string, d: string) => boolean }) {
  const [offset, setOffset] = useState(0)
  const days = weekDays(addDays(new Date(), offset * 7))
  const today = dayKey()
  const total = habits.length * days.filter((d) => d <= today).length
  const checked = habits.reduce((s, h) => s + days.filter((d) => isDoneOn(h.id, d)).length, 0)

  return (
    <Card>
      <CardHeader
        icon={<LayoutGrid />}
        title={offset === 0 ? 'This week' : `Week of ${format(parseDay(days[0]), 'MMM d')}`}
        action={
          <>
            <IconButton label="Previous week" onClick={() => setOffset((o) => o - 1)}>
              <ChevronLeft />
            </IconButton>
            <IconButton label="Next week" disabled={offset >= 0} onClick={() => setOffset((o) => o + 1)} className="disabled:opacity-30">
              <ChevronRight />
            </IconButton>
          </>
        }
      />
      <div className="grid grid-cols-[minmax(2.5rem,1fr)_repeat(7,minmax(0,32px))] items-center gap-x-1 gap-y-1.5">
        <span />
        {days.map((d) => (
          <span key={d} className={cx('text-center text-[11px] font-semibold', d === today ? 'text-accent-ink' : 'text-text-2')}>
            {format(parseDay(d), 'EEEEE')}
          </span>
        ))}
        {habits.map((h) => (
          <WeekRow key={h.id} habit={h} days={days} today={today} isDoneOn={isDoneOn} />
        ))}
      </div>
      <p className="mt-3 border-t border-line pt-3 text-xs text-text-2">
        <b className="text-text">{checked}</b> of {total} check-offs so far. Tap a square to fill in a day you forgot.
      </p>
    </Card>
  )
}

function WeekRow({ habit, days, today, isDoneOn }: { habit: Habit; days: string[]; today: string; isDoneOn: (h: string, d: string) => boolean }) {
  return (
    <>
      <span className="truncate pr-1 text-xs">{habit.name}</span>
      {days.map((d) => {
        const on = isDoneOn(habit.id, d)
        const future = d > today
        return (
          <button
            key={d}
            type="button"
            role="checkbox"
            aria-checked={on}
            aria-label={`${habit.name}, ${format(parseDay(d), 'EEEE MMM d')}`}
            disabled={future}
            onClick={() => setHabitDone(habit.id, d, !on)}
            className={cx(
              'flex size-8 items-center justify-center rounded-md transition-colors',
              future ? 'border border-dashed border-line' : on ? 'bg-accent text-on-accent' : 'bg-track hover:bg-accent/30',
            )}
          >
            {on && <Check className="size-3.5" strokeWidth={3} />}
          </button>
        )
      })}
    </>
  )
}

function MonthCalendar({ habits, isDoneOn }: { habits: Habit[]; isDoneOn: (h: string, d: string) => boolean }) {
  const [month, setMonth] = useState(() => startOfMonth(new Date()))
  const [filter, setFilter] = useState<string>('all')
  const [day, setDay] = useState<string | null>(null)
  const today = dayKey()
  const shown = filter === 'all' ? habits : habits.filter((h) => h.id === filter)

  const cells = useMemo(() => {
    const start = startOfWeek(month, { weekStartsOn: 1 })
    const end = endOfMonth(month)
    const out: Date[] = []
    for (let d = start; d <= end || getDay(d) !== 1; d = addDays(d, 1)) out.push(d)
    return out
  }, [month])

  const monthDays = cells.filter((d) => isSameMonth(d, month) && dayKey(d) <= today)
  const fullDays = monthDays.filter((d) => shown.length && shown.every((h) => isDoneOn(h.id, dayKey(d)))).length
  const isCurrent = isSameMonth(month, new Date())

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
            <IconButton label="Next month" disabled={isCurrent} onClick={() => setMonth((m) => addMonths(m, 1))} className="disabled:opacity-30">
              <ChevronRight />
            </IconButton>
          </>
        }
      />
      <select
        aria-label="Habit shown in calendar"
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        className="mb-3 h-9 w-full rounded-lg border border-line bg-bg-2 px-3 text-sm"
      >
        <option value="all">All habits</option>
        {habits.map((h) => (
          <option key={h.id} value={h.id}>
            {h.name}
          </option>
        ))}
      </select>
      <div className="grid grid-cols-7 gap-1 text-center">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((l, i) => (
          <span key={i} className="text-[11px] font-semibold text-text-2">
            {l}
          </span>
        ))}
        {cells.map((d) => {
          const key = dayKey(d)
          const inMonth = isSameMonth(d, month)
          const future = key > today
          const n = shown.filter((h) => isDoneOn(h.id, key)).length
          const frac = shown.length ? n / shown.length : 0
          return (
            <button
              key={key}
              type="button"
              disabled={!inMonth || future}
              onClick={() => setDay(key)}
              aria-label={`${format(d, 'MMMM d')}: ${n} of ${shown.length} done`}
              className={cx(
                'relative flex aspect-square items-center justify-center rounded-md text-xs font-semibold tabular',
                !inMonth && 'invisible',
                future && 'border border-dashed border-line text-text-2',
                !future && frac === 0 && 'bg-track text-text-2',
                key === today && 'ring-2 ring-accent ring-offset-1 ring-offset-[var(--card)]',
              )}
              style={!future && frac > 0 ? { background: `color-mix(in srgb, var(--accent) ${Math.round(30 + frac * 70)}%, transparent)`, color: frac >= 0.6 ? 'var(--on-accent)' : undefined } : undefined}
            >
              {format(d, 'd')}
            </button>
          )
        })}
      </div>
      <p className="mt-3 border-t border-line pt-3 text-xs text-text-2">
        {filter === 'all' ? 'Every habit done' : 'Done'} on <b className="text-text">{fullDays}</b> day{fullDays === 1 ? '' : 's'} this month. Tap a day to
        update it.
      </p>
      {day && (
        <Sheet open onClose={() => setDay(null)} title={format(parseDay(day), 'EEEE, MMMM d')}>
          <ul className="flex flex-col gap-1.5">
            {habits.map((h) => {
              const on = isDoneOn(h.id, day)
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setHabitDone(h.id, day, !on)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm',
                      on ? 'border-accent/40 bg-accent-soft' : 'border-line bg-bg-2',
                    )}
                  >
                    <span className={cx('flex size-5 items-center justify-center rounded-md border', on ? 'border-accent bg-accent text-on-accent' : 'border-line')}>
                      {on && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    {h.name}
                  </button>
                </li>
              )
            })}
          </ul>
          {habits.length === 0 && <Note>No habits yet.</Note>}
        </Sheet>
      )}
    </Card>
  )
}
