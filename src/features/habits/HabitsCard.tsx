import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowUp, Check, ListChecks, Plus, Settings2, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, CardHeader, cx, IconButton, Input, Note, Sheet } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey } from '../../lib/dates'
import type { Habit, HabitLog } from '../../lib/types'

export const HABIT_SUGGESTIONS = [
  'Complete planned workout',
  'Drink enough water',
  'Eat balanced meals',
  'Complete planned cardio',
  'Get 7+ hours of sleep',
  'Daily mobility work',
]

export function useHabits() {
  return useLiveQuery(async () => (await db.habits.orderBy('order').toArray()).filter((h) => !h.archived), [])
}

export async function addHabit(name: string) {
  const n = name.trim()
  if (!n) return
  const last = await db.habits.orderBy('order').last()
  await save<Habit>('habits', { id: uid(), name: n, order: (last?.order ?? 0) + 1, archived: false })
}

/** One log per habit per day; the id is deterministic so devices converge on the same row. */
export async function setHabitDone(habitId: string, date: string, done: boolean) {
  const id = `${habitId}_${date}`
  const existing = await db.habitLogs.get(id)
  await save<HabitLog>('habitLogs', { id, createdAt: existing?.createdAt, habitId, date, done })
}

export function HabitsCard() {
  const today = dayKey()
  const habits = useHabits()
  const logs = useLiveQuery(() => db.habitLogs.where('date').equals(today).toArray(), [today])
  const [manage, setManage] = useState(false)

  const doneIds = new Set(logs?.filter((l) => l.done).map((l) => l.habitId))
  const total = habits?.length ?? 0
  const done = habits?.filter((h) => doneIds.has(h.id)).length ?? 0

  return (
    <Card>
      <CardHeader
        icon={<ListChecks />}
        title="Habits"
        meta={total ? `${done}/${total}` : undefined}
        action={
          <IconButton label="Manage habits" onClick={() => setManage(true)}>
            <Settings2 />
          </IconButton>
        }
      />
      {habits && habits.length === 0 ? (
        <div className="flex flex-col items-start gap-3">
          <Note>Pick a few small daily habits to build. You choose them — nothing is pre-filled.</Note>
          <Button size="sm" variant="primary" onClick={() => setManage(true)}>
            <Plus /> Add habits
          </Button>
        </div>
      ) : (
        <>
          <ul className="flex flex-col gap-1.5">
            {habits?.map((h) => {
              const isDone = doneIds.has(h.id)
              return (
                <li key={h.id}>
                  <button
                    type="button"
                    role="checkbox"
                    aria-checked={isDone}
                    onClick={() => setHabitDone(h.id, today, !isDone)}
                    className={cx(
                      'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left text-sm transition-colors',
                      isDone ? 'border-accent/40 bg-accent-soft' : 'border-line bg-bg-2 hover:border-accent/40',
                    )}
                  >
                    <span
                      className={cx(
                        'flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors',
                        isDone ? 'border-accent bg-accent text-on-accent' : 'border-line',
                      )}
                    >
                      {isDone && <Check className="size-3.5" strokeWidth={3} />}
                    </span>
                    <span className={cx(isDone && 'text-text-2')}>{h.name}</span>
                  </button>
                </li>
              )
            })}
          </ul>
          {total > 0 && done === total && (
            <p className="mt-3 text-sm font-semibold text-accent-ink">Every habit checked off today. Nicely done.</p>
          )}
        </>
      )}
      <ManageHabitsSheet open={manage} onClose={() => setManage(false)} habits={habits ?? []} />
    </Card>
  )
}

export function ManageHabitsSheet({ open, onClose, habits }: { open: boolean; onClose: () => void; habits: Habit[] }) {
  const [name, setName] = useState('')
  const existing = new Set(habits.map((h) => h.name.toLowerCase()))

  const move = async (i: number, dir: -1 | 1) => {
    const a = habits[i]
    const b = habits[i + dir]
    if (!a || !b) return
    await save<Habit>('habits', { ...a, order: b.order })
    await save<Habit>('habits', { ...b, order: a.order })
  }

  return (
    <Sheet open={open} onClose={onClose} title="Manage habits">
      <form
        className="mb-4 flex gap-2"
        onSubmit={async (e) => {
          e.preventDefault()
          await addHabit(name)
          setName('')
        }}
      >
        <Input aria-label="New habit" placeholder="New habit…" value={name} onChange={(e) => setName(e.target.value)} />
        <Button type="submit" variant="primary" disabled={!name.trim()}>
          Add
        </Button>
      </form>

      {habits.length > 0 && (
        <ul className="mb-5 divide-y divide-line rounded-lg border border-line">
          {habits.map((h, i) => (
            <li key={h.id} className="flex items-center gap-1 py-1 pl-3 pr-1">
              <input
                aria-label="Habit name"
                defaultValue={h.name}
                onBlur={(e) => {
                  const v = e.target.value.trim()
                  if (v && v !== h.name) save<Habit>('habits', { ...h, name: v })
                  else e.target.value = h.name
                }}
                className="h-9 min-w-0 flex-1 bg-transparent text-sm focus:outline-none"
              />
              <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30">
                <ArrowUp />
              </IconButton>
              <IconButton label="Move down" disabled={i === habits.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30">
                <ArrowDown />
              </IconButton>
              <IconButton
                label="Delete habit"
                onClick={async () => {
                  if (!confirm(`Delete "${h.name}" and its history?`)) return
                  const logs = await db.habitLogs.where('habitId').equals(h.id).primaryKeys()
                  for (const id of logs) await remove('habitLogs', id)
                  await remove('habits', h.id)
                }}
              >
                <Trash2 />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-2">Ideas (tap to add)</p>
      <div className="flex flex-wrap gap-1.5">
        {HABIT_SUGGESTIONS.filter((s) => !existing.has(s.toLowerCase())).map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => addHabit(s)}
            className="rounded-full border border-line px-3 py-1.5 text-xs text-text-2 hover:border-accent hover:text-text"
          >
            + {s}
          </button>
        ))}
      </div>
    </Sheet>
  )
}
