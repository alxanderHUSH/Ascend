import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { Droplet, List, Plus, Trash2, Undo2 } from 'lucide-react'
import { useState } from 'react'
import { Button, Card, CardHeader, Field, IconButton, Input, Note, ProgressRing, Sheet } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey, lastNDays, parseDay } from '../../lib/dates'
import type { Settings, WaterLog } from '../../lib/types'
import { displayToMl, formatVolume, mlToDisplay } from '../../lib/units'

export async function addWater(ml: number, date = dayKey()) {
  if (!(ml > 0)) return
  await save<WaterLog>('water', { id: uid(), date, at: Date.now(), ml: Math.round(ml), source: 'manual' })
}

export function useWaterWeek() {
  return useLiveQuery(async () => {
    const days = lastNDays(7)
    const rows = await db.water.where('date').between(days[0], days[6], true, true).toArray()
    return days.map((d) => ({ date: d, ml: rows.filter((r) => r.date === d).reduce((s, r) => s + r.ml, 0) }))
  }, [])
}

export function WaterCard({ settings }: { settings: Settings }) {
  const today = dayKey()
  const unit = settings.units.volume
  const goal = settings.goals.waterMl
  const logs = useLiveQuery(() => db.water.where('date').equals(today).sortBy('at'), [today])
  const week = useWaterWeek()
  const [open, setOpen] = useState(false)

  const total = logs?.reduce((s, l) => s + l.ml, 0) ?? 0
  const last = logs?.[logs.length - 1]
  const pct = goal ? Math.round((total / goal) * 100) : 0

  return (
    <Card>
      <CardHeader
        icon={<Droplet />}
        title="Water"
        action={
          <>
            {last && (
              <IconButton label="Undo last entry" onClick={() => remove('water', last.id)}>
                <Undo2 />
              </IconButton>
            )}
            <IconButton label="Today's entries" onClick={() => setOpen(true)}>
              <List />
            </IconButton>
          </>
        }
      />
      <div className="flex items-center gap-5">
        <ProgressRing value={total} max={goal} label="Water intake today">
          <span className="font-display tabular text-2xl font-extrabold leading-none">{mlToDisplay(total, unit)}</span>
          <span className="mt-0.5 text-[11px] text-text-2">of {formatVolume(goal, unit)}</span>
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-sm text-text-2">
            {total === 0 ? 'Nothing logged yet today.' : pct >= 100 ? 'Goal reached today.' : `${pct}% of your goal`}
          </p>
          <div className="grid grid-cols-2 gap-1.5">
            {settings.waterServingsMl.map((ml) => (
              <Button key={ml} size="sm" onClick={() => addWater(ml)} aria-label={`Add ${formatVolume(ml, unit)}`}>
                <Plus />
                {mlToDisplay(ml, unit)}
                <span className="text-text-2">{unit}</span>
              </Button>
            ))}
          </div>
        </div>
      </div>
      {week && <WeekBars data={week} goal={goal} unit={unit} />}
      <WaterSheet open={open} onClose={() => setOpen(false)} logs={logs ?? []} settings={settings} />
    </Card>
  )
}

function WeekBars({ data, goal, unit }: { data: { date: string; ml: number }[]; goal: number; unit: Settings['units']['volume'] }) {
  const max = Math.max(goal, ...data.map((d) => d.ml)) || 1
  const goalPct = (goal / max) * 100
  return (
    <div className="mt-4 border-t border-line pt-3">
      <div className="mb-1.5 flex justify-between text-[11px] text-text-2">
        <span>Last 7 days</span>
        <span>Dashed line = goal</span>
      </div>
      <div className="relative flex h-14 items-end gap-1.5">
        <div
          className="pointer-events-none absolute inset-x-0 border-t border-dashed border-text-2/50"
          style={{ bottom: `${goalPct}%` }}
        />
        {data.map((d) => (
          <div key={d.date} className="group relative flex h-full flex-1 flex-col justify-end">
            <div
              className="w-full rounded-t-[4px] bg-accent transition-[height] duration-500"
              style={{ height: `${(d.ml / max) * 100}%`, minHeight: d.ml ? 3 : 0, opacity: d.ml >= goal ? 1 : 0.55 }}
            />
            <div className="pointer-events-none absolute bottom-full left-1/2 z-10 mb-1 hidden -translate-x-1/2 whitespace-nowrap rounded-md border border-line bg-bg-2 px-2 py-1 text-[11px] shadow group-hover:block">
              {format(parseDay(d.date), 'EEE d')}: <b>{formatVolume(d.ml, unit)}</b>
            </div>
          </div>
        ))}
      </div>
      <div className="mt-1 flex gap-1.5">
        {data.map((d) => (
          <span key={d.date} className="flex-1 text-center text-[10px] text-text-2">
            {format(parseDay(d.date), 'EEEEE')}
          </span>
        ))}
      </div>
    </div>
  )
}

function WaterSheet({
  open,
  onClose,
  logs,
  settings,
}: {
  open: boolean
  onClose: () => void
  logs: WaterLog[]
  settings: Settings
}) {
  const unit = settings.units.volume
  const [amount, setAmount] = useState('')
  const submit = async () => {
    const v = parseFloat(amount)
    if (!(v > 0)) return
    await addWater(displayToMl(v, unit))
    setAmount('')
  }
  return (
    <Sheet open={open} onClose={onClose} title="Water today">
      <form
        className="mb-4 flex items-end gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          submit()
        }}
      >
        <div className="flex-1">
          <Field label={`Custom amount (${unit})`}>
            {(id) => (
              <Input id={id} inputMode="decimal" type="number" min="0" step="any" value={amount} onChange={(e) => setAmount(e.target.value)} />
            )}
          </Field>
        </div>
        <Button type="submit" variant="primary" disabled={!(parseFloat(amount) > 0)}>
          Add
        </Button>
      </form>
      {logs.length === 0 ? (
        <Note>No entries yet today.</Note>
      ) : (
        <ul className="divide-y divide-line">
          {[...logs].reverse().map((l) => (
            <li key={l.id} className="flex items-center gap-3 py-2">
              <span className="w-16 text-sm text-text-2 tabular">{format(l.at, 'h:mm a')}</span>
              <span className="font-display font-bold tabular">{formatVolume(l.ml, unit)}</span>
              <IconButton label="Delete entry" className="ml-auto" onClick={() => remove('water', l.id)}>
                <Trash2 />
              </IconButton>
            </li>
          ))}
        </ul>
      )}
    </Sheet>
  )
}
