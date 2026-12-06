import { useLiveQuery } from 'dexie-react-hooks'
import { Activity, ClipboardCheck, Droplet, Dumbbell, Moon, Salad, Scale } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router-dom'
import { AddFoodSheet } from '../features/nutrition/AddFood'
import { defaultMeal } from '../features/nutrition/FoodLog'
import { BodySheet } from '../features/progress/Body'
import { SleepSheet } from '../features/sleep/SleepCard'
import { CardioSheet } from '../features/training/Cardio'
import { addWater } from '../features/water/WaterCard'
import { db } from '../lib/db'
import { dayKey } from '../lib/dates'
import { useSettings } from '../lib/settings'
import { startWorkout, useActiveWorkout } from '../lib/training'
import { formatVolume } from '../lib/units'
import { Sheet } from './ui'

type Open = 'menu' | 'food' | 'cardio' | 'sleep' | 'body' | null

/** The centre "+" button: log anything in one or two taps. */
export function useQuickAdd() {
  const [open, setOpen] = useState<Open>(null)
  return { open: () => setOpen('menu'), element: <QuickAddSheets state={open} setState={setOpen} /> }
}

function QuickAddSheets({ state, setState }: { state: Open; setState: (s: Open) => void }) {
  const settings = useSettings()
  const navigate = useNavigate()
  const today = dayKey()
  const active = useActiveWorkout()
  const plannedToday = useLiveQuery(async () => (await db.routines.toArray()).find((r) => !r.archived && r.days.includes(new Date().getDay())), [])
  const sleepToday = useLiveQuery(() => db.sleep.where('date').equals(today).first(), [today])
  const [added, setAdded] = useState<string | null>(null)
  if (!settings) return null
  const close = () => {
    setState(null)
    setAdded(null)
  }
  const go = (to: string) => {
    close()
    navigate(to)
  }

  return (
    <>
      <Sheet open={state === 'menu'} onClose={close} title="Quick log">
        <p className="label-caps mb-2">Water</p>
        <div className="mb-5 grid grid-cols-4 gap-2">
          {settings.waterServingsMl.map((ml) => (
            <button
              key={ml}
              type="button"
              onClick={async () => {
                await addWater(ml)
                setAdded(`Added ${formatVolume(ml, settings.units.volume)} of water.`)
              }}
              className="surface flex h-16 flex-col items-center justify-center rounded-2xl text-sm font-semibold hover:border-accent/50"
              aria-label={`Add ${formatVolume(ml, settings.units.volume)} of water`}
            >
              <Droplet className="mb-0.5 size-4 text-ring-2" />+{formatVolume(ml, settings.units.volume)}
            </button>
          ))}
        </div>
        {added && (
          <p role="status" className="-mt-3 mb-4 text-sm font-semibold text-accent-ink">
            {added}
          </p>
        )}
        <p className="label-caps mb-2">Log</p>
        <div className="grid grid-cols-2 gap-2">
          <Tile
            icon={<Dumbbell />}
            label={active ? 'Resume workout' : plannedToday ? `Start ${plannedToday.name}` : 'Start workout'}
            onClick={async () => go(`/training/workout/${active ? active.id : await startWorkout(plannedToday)}`)}
          />
          <Tile icon={<Activity />} label="Cardio" onClick={() => setState('cardio')} />
          <Tile icon={<Salad />} label="Food" onClick={() => setState('food')} />
          <Tile icon={<ClipboardCheck />} label="Check-in" onClick={() => go('/checkin')} />
          <Tile icon={<Moon />} label="Sleep" onClick={() => setState('sleep')} />
          <Tile icon={<Scale />} label="Weight" onClick={() => setState('body')} />
        </div>
      </Sheet>
      <AddFoodSheet open={state === 'food'} onClose={close} date={today} meal={defaultMeal()} />
      <CardioSheet open={state === 'cardio'} onClose={close} settings={settings} />
      <SleepSheet open={state === 'sleep'} onClose={close} existing={sleepToday ?? undefined} date={today} />
      {state === 'body' && <BodySheet date={today} onClose={close} settings={settings} />}
    </>
  )
}

function Tile({ icon, label, onClick }: { icon: ReactNode; label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="surface flex h-14 items-center gap-3 rounded-2xl px-3.5 text-left text-sm font-semibold hover:border-accent/50"
    >
      <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft text-accent-ink [&_svg]:size-4">{icon}</span>
      <span className="min-w-0 truncate">{label}</span>
    </button>
  )
}
