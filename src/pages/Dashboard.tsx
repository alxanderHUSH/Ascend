import { format } from 'date-fns'
import { ArrowDown, ArrowUp, SlidersHorizontal } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Button, cx, IconButton, Sheet, Toggle } from '../components/ui'
import {
  ActivityCard,
  ConsistencyCard,
  HealthStatusCard,
  NutritionCard,
  ProgressCard,
  RemindersCard,
} from '../features/dashboard/cards'
import { LiveStats, RingsCard, WorkoutHero } from '../features/dashboard/home'
import { TodayCard } from '../features/checkin/TodayCard'
import { HabitsCard } from '../features/habits/HabitsCard'
import { SleepCard } from '../features/sleep/SleepCard'
import { WaterCard } from '../features/water/WaterCard'
import { greeting } from '../lib/dates'
import { DASHBOARD_CARDS, DEFAULT_SETTINGS, updateSettings } from '../lib/settings'
import type { DashboardCardId, Settings } from '../lib/types'

const WIDE: DashboardCardId[] = ['stats']

function renderCard(id: DashboardCardId, s: Settings): ReactNode {
  switch (id) {
    case 'workout':
      return <WorkoutHero settings={s} />
    case 'rings':
      return <RingsCard settings={s} />
    case 'stats':
      return <LiveStats />
    case 'nutrition':
      return <NutritionCard settings={s} />
    case 'water':
      return <WaterCard settings={s} />
    case 'sleep':
      return <SleepCard settings={s} />
    case 'activity':
      return <ActivityCard />
    case 'habits':
      return <HabitsCard />
    case 'consistency':
      return <ConsistencyCard settings={s} />
    case 'reminders':
      return <RemindersCard settings={s} />
    case 'health':
      return <HealthStatusCard />
    case 'progress':
      return <ProgressCard settings={s} />
    case 'today':
      return <TodayCard settings={s} />
  }
}

export function Dashboard({ settings }: { settings: Settings }) {
  const [customize, setCustomize] = useState(false)
  const now = new Date()
  const visible = settings.dashboard.filter((c) => c.visible)

  return (
    <>
      <header className="mb-5 flex items-end gap-3">
        <div className="min-w-0">
          <p className="text-[13px] font-medium text-text-2">{format(now, 'EEEE, MMM d')}</p>
          <h1 className="mt-0.5 font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">
            {greeting(now)}
            {settings.name ? `, ${settings.name}` : ''}
          </h1>
        </div>
        <IconButton label="Customize dashboard" className="surface ml-auto" onClick={() => setCustomize(true)}>
          <SlidersHorizontal />
        </IconButton>
      </header>

      {visible.length === 0 ? (
        <div className="rounded-[22px] border border-dashed border-line p-8 text-center">
          <p className="text-sm text-text-2">All dashboard cards are hidden.</p>
          <Button className="mt-3" onClick={() => setCustomize(true)}>
            Choose cards
          </Button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
          {visible.map((c) => (
            <div key={c.id} className={cx('[&>section]:h-full', WIDE.includes(c.id) && 'md:col-span-2 xl:col-span-3')}>
              {renderCard(c.id, settings)}
            </div>
          ))}
        </div>
      )}

      <CustomizeSheet open={customize} onClose={() => setCustomize(false)} settings={settings} />
    </>
  )
}

export function CustomizeSheet({ open, onClose, settings }: { open: boolean; onClose: () => void; settings: Settings }) {
  const cards = settings.dashboard
  const meta = (id: DashboardCardId) => DASHBOARD_CARDS.find((c) => c.id === id)!
  const set = (next: typeof cards) => updateSettings({ dashboard: next })
  const move = (i: number, dir: -1 | 1) => {
    const next = [...cards]
    ;[next[i], next[i + dir]] = [next[i + dir], next[i]]
    set(next)
  }
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Customize dashboard"
      footer={
        <div className="flex">
          <Button variant="ghost" onClick={() => set(DEFAULT_SETTINGS.dashboard)}>
            Reset to default
          </Button>
          <Button variant="primary" className="ml-auto" onClick={onClose}>
            Done
          </Button>
        </div>
      }
    >
      <ul className="flex flex-col gap-1.5">
        {cards.map((c, i) => (
          <li key={c.id} className="flex items-center gap-2 rounded-lg border border-line bg-card px-3 py-2">
            <Toggle
              label={`Show ${meta(c.id).label}`}
              checked={c.visible}
              onChange={(v) => set(cards.map((x) => (x.id === c.id ? { ...x, visible: v } : x)))}
            />
            <div className="ml-1 min-w-0 flex-1">
              <div className={cx('text-sm font-semibold', !c.visible && 'text-text-2')}>{meta(c.id).label}</div>
              <div className="truncate text-xs text-text-2">{meta(c.id).description}</div>
            </div>
            <IconButton label="Move up" disabled={i === 0} onClick={() => move(i, -1)} className="disabled:opacity-30">
              <ArrowUp />
            </IconButton>
            <IconButton label="Move down" disabled={i === cards.length - 1} onClick={() => move(i, 1)} className="disabled:opacity-30">
              <ArrowDown />
            </IconButton>
          </li>
        ))}
      </ul>
    </Sheet>
  )
}
