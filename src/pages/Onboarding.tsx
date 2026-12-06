import { Check } from 'lucide-react'
import { useState } from 'react'
import { Logo } from '../components/Layout'
import { Button, cx, Field, Input, Segmented } from '../components/ui'
import { addHabit, HABIT_SUGGESTIONS } from '../features/habits/HabitsCard'
import { updateSettings } from '../lib/settings'
import type { Settings, ThemeChoice } from '../lib/types'
import { displayToMl, mlToDisplay } from '../lib/units'

export function Onboarding({ settings }: { settings: Settings }) {
  const [name, setName] = useState(settings.name)
  const [metric, setMetric] = useState<'imperial' | 'metric'>('imperial')
  const [theme, setTheme] = useState<ThemeChoice>(settings.theme)
  const volume = metric === 'imperial' ? 'oz' : 'ml'
  const [water, setWater] = useState(String(mlToDisplay(settings.goals.waterMl, 'oz')))
  const [habits, setHabits] = useState<string[]>([])

  const finish = async () => {
    for (const h of habits) await addHabit(h)
    const w = parseFloat(water)
    await updateSettings({
      name: name.trim(),
      theme,
      units:
        metric === 'imperial'
          ? { weight: 'lb', distance: 'mi', volume: 'oz' }
          : { weight: 'kg', distance: 'km', volume: 'ml' },
      goals: { ...settings.goals, waterMl: w > 0 ? Math.round(displayToMl(w, volume)) : settings.goals.waterMl },
      onboarded: true,
    })
  }

  return (
    <div className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="w-full max-w-md animate-rise">
        <div className="mb-8 flex items-center gap-3">
          <Logo size={36} />
          <div>
            <h1 className="font-display text-2xl font-extrabold tracking-tight">Welcome to Ascend</h1>
            <p className="text-sm text-text-2">A minute of setup. Everything can be changed later.</p>
          </div>
        </div>
        <div className="flex flex-col gap-5 rounded-2xl border border-line bg-card p-5 sm:p-6">
          <Field label="Your first name">
            {(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" autoFocus />}
          </Field>
          <Field label="Units">
            {() => (
              <Segmented
                label="Units"
                value={metric}
                options={[
                  { value: 'imperial', label: 'lb · mi · fl oz' },
                  { value: 'metric', label: 'kg · km · ml' },
                ]}
                onChange={(v) => {
                  const w = parseFloat(water)
                  if (w > 0) setWater(String(mlToDisplay(displayToMl(w, volume), v === 'imperial' ? 'oz' : 'ml')))
                  setMetric(v)
                }}
              />
            )}
          </Field>
          <Field label="Theme">
            {() => (
              <Segmented
                label="Theme"
                value={theme}
                options={[
                  { value: 'midnight', label: 'Midnight / Blue' },
                  { value: 'bluewhite', label: 'Blue / White' },
                ]}
                onChange={(t) => {
                  setTheme(t)
                  updateSettings({ theme: t })
                }}
              />
            )}
          </Field>
          <Field label={`Daily water goal (${volume})`}>
            {(id) => <Input id={id} type="number" inputMode="decimal" min="1" value={water} onChange={(e) => setWater(e.target.value)} />}
          </Field>
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-2">Habits to track (optional)</p>
            <div className="flex flex-wrap gap-1.5">
              {HABIT_SUGGESTIONS.map((h) => {
                const on = habits.includes(h)
                return (
                  <button
                    key={h}
                    type="button"
                    aria-pressed={on}
                    onClick={() => setHabits(on ? habits.filter((x) => x !== h) : [...habits, h])}
                    className={cx(
                      'inline-flex items-center gap-1 rounded-full border px-3 py-1.5 text-xs transition-colors',
                      on ? 'border-accent bg-accent-soft text-text' : 'border-line text-text-2 hover:text-text',
                    )}
                  >
                    {on && <Check className="size-3 text-accent-ink" />}
                    {h}
                  </button>
                )
              })}
            </div>
          </div>
          <Button variant="primary" className="h-11" onClick={finish}>
            Get started
          </Button>
        </div>
      </div>
    </div>
  )
}
