import { addDays, format, isToday, isYesterday } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { BookmarkPlus, ChevronLeft, ChevronRight, Copy, Plus, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Bar, Button, Card, CardHeader, Field, IconButton, Input, Note, ProgressRing, Segmented, Sheet } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey, parseDay, weekDays } from '../../lib/dates'
import { copyEntries, MEALS, scale, sum } from '../../lib/nutrition'
import type { FoodEntry, Meal, SavedMeal, Settings } from '../../lib/types'
import { Bars } from '../training/charts'
import { AddFoodSheet, AmountPicker, MacroLine } from './AddFood'

export function dayLabel(d: string) {
  const date = parseDay(d)
  if (isToday(date)) return 'Today'
  if (isYesterday(date)) return 'Yesterday'
  return format(date, 'EEE, MMM d')
}

export function FoodLogPage({ settings }: { settings: Settings }) {
  const [date, setDate] = useState(dayKey())
  const entries = useLiveQuery(() => db.food.where('date').equals(date).sortBy('createdAt'), [date])
  const [adding, setAdding] = useState<Meal | null>(null)
  const [editing, setEditing] = useState<FoodEntry | null>(null)
  const [savingMeal, setSavingMeal] = useState<FoodEntry[] | null>(null)
  const shift = (n: number) => setDate(dayKey(addDays(parseDay(date), n)))

  if (!entries) return null
  const totals = sum(entries)

  return (
    <>
      <h1 className="sr-only">Food log</h1>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <IconButton label="Previous day" onClick={() => shift(-1)}>
          <ChevronLeft />
        </IconButton>
        <h2 className="min-w-28 text-center font-display text-base font-bold">{dayLabel(date)}</h2>
        <IconButton label="Next day" onClick={() => shift(1)} disabled={date >= dayKey()}>
          <ChevronRight />
        </IconButton>
        {date !== dayKey() && (
          <Button size="sm" variant="ghost" onClick={() => setDate(dayKey())}>
            Today
          </Button>
        )}
        <Button variant="primary" className="ml-auto" onClick={() => setAdding(defaultMeal())}>
          <Plus /> Add food
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.4fr)]">
        <div className="flex flex-col gap-4">
          <TotalsCard totals={totals} settings={settings} />
          <WeekCard date={date} settings={settings} />
        </div>
        <div className="flex flex-col gap-3">
          {MEALS.map((m) => (
            <MealSection
              key={m.value}
              meal={m.value}
              label={m.label}
              date={date}
              entries={entries.filter((e) => e.meal === m.value)}
              onAdd={() => setAdding(m.value)}
              onEdit={setEditing}
              onSaveMeal={setSavingMeal}
            />
          ))}
        </div>
      </div>

      <AddFoodSheet open={adding != null} onClose={() => setAdding(null)} date={date} meal={adding ?? 'snack'} />
      <EditEntrySheet entry={editing} onClose={() => setEditing(null)} />
      <SaveMealSheet items={savingMeal} onClose={() => setSavingMeal(null)} />
    </>
  )
}

export function defaultMeal(): Meal {
  const h = new Date().getHours()
  return h < 11 ? 'breakfast' : h < 15 ? 'lunch' : h < 21 ? 'dinner' : 'snack'
}

/* ------------------------------------------------------------------ totals */

function TotalsCard({ totals, settings }: { totals: ReturnType<typeof sum>; settings: Settings }) {
  const g = settings.goals
  const macros = [
    { label: 'Protein', v: totals.proteinG, goal: g.proteinG },
    { label: 'Carbs', v: totals.carbsG, goal: g.carbsG },
    { label: 'Fat', v: totals.fatG, goal: g.fatG },
    { label: 'Fiber', v: totals.fiberG ?? 0, goal: g.fiberG },
  ]
  return (
    <Card>
      <div className="flex items-center gap-5">
        <ProgressRing value={totals.calories} max={g.calories ?? 0} label="Calories eaten">
          <div className="text-center">
            <div className="font-display tabular text-2xl font-extrabold leading-none">{totals.calories.toLocaleString()}</div>
            <div className="mt-1 text-[11px] text-text-2">kcal</div>
          </div>
        </ProgressRing>
        <div className="min-w-0 flex-1 text-sm">
          {g.calories ? (
            <>
              <div className="text-text-2">Target {g.calories.toLocaleString()} kcal</div>
              <div className="mt-1 font-semibold">
                {totals.calories <= g.calories
                  ? `${(g.calories - totals.calories).toLocaleString()} kcal to go`
                  : `${(totals.calories - g.calories).toLocaleString()} kcal past your target`}
              </div>
            </>
          ) : (
            <Note>No calorie target set. That's fine; you can add one in Profile → Goals.</Note>
          )}
        </div>
      </div>
      <div className="mt-5 grid grid-cols-2 gap-x-4 gap-y-3">
        {macros.map((m) => (
          <div key={m.label}>
            <div className="mb-1 flex justify-between text-xs">
              <span className="text-text-2">{m.label}</span>
              <span className="tabular font-semibold">
                {Math.round(m.v)}
                {m.goal ? <span className="font-normal text-text-2"> / {m.goal}</span> : ''} g
              </span>
            </div>
            {m.goal ? <Bar value={m.v} max={m.goal} label={m.label} /> : <div className="h-1.5 rounded-full bg-track" />}
          </div>
        ))}
      </div>
    </Card>
  )
}

function WeekCard({ date, settings }: { date: string; settings: Settings }) {
  const days = useMemo(() => weekDays(parseDay(date)), [date])
  const rows = useLiveQuery(() => db.food.where('date').between(days[0], days[6], true, true).toArray(), [days])
  if (!rows) return null
  const byDay = days.map((d) => sum(rows.filter((r) => r.date === d)))
  const loggedDays = days.filter((d) => rows.some((r) => r.date === d))
  const avg = (k: 'calories' | 'proteinG' | 'carbsG' | 'fatG') =>
    loggedDays.length ? Math.round(loggedDays.reduce((s, d) => s + byDay[days.indexOf(d)][k], 0) / loggedDays.length) : 0
  return (
    <Card>
      <CardHeader title="This week" meta={`${loggedDays.length} of 7 days logged`} />
      <Bars
        name="kcal"
        height={150}
        data={days.map((d, i) => ({ date: d, value: byDay[i].calories }))}
        format={(v) => `${Math.round(v)}`}
        xFormat={(d) => format(parseDay(d), 'EEEEE')}
      />
      {loggedDays.length > 0 ? (
        <div className="mt-3 grid grid-cols-4 gap-2 text-center">
          {(
            [
              ['kcal', avg('calories'), settings.goals.calories],
              ['Protein', avg('proteinG'), settings.goals.proteinG],
              ['Carbs', avg('carbsG'), settings.goals.carbsG],
              ['Fat', avg('fatG'), settings.goals.fatG],
            ] as const
          ).map(([l, v, goal]) => (
            <div key={l} className="rounded-lg bg-bg-2 px-1 py-2">
              <div className="font-display tabular text-base font-bold">
                {v}
                {l !== 'kcal' && <span className="text-xs font-normal text-text-2">g</span>}
              </div>
              <div className="text-[10px] text-text-2">
                avg {l}
                {goal ? ` · target ${goal}` : ''}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="mt-2 text-xs text-text-2">Averages appear once you log a day this week.</p>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ meal section */

function MealSection({
  meal,
  label,
  date,
  entries,
  onAdd,
  onEdit,
  onSaveMeal,
}: {
  meal: Meal
  label: string
  date: string
  entries: FoodEntry[]
  onAdd: () => void
  onEdit: (e: FoodEntry) => void
  onSaveMeal: (items: FoodEntry[]) => void
}) {
  const yesterday = dayKey(addDays(parseDay(date), -1))
  const prev = useLiveQuery(
    () => db.food.where('date').equals(yesterday).filter((e) => e.meal === meal).toArray(),
    [yesterday, meal],
  )
  const t = sum(entries)
  return (
    <Card className="!p-0">
      <div className="flex items-center gap-2 border-b border-line px-4 py-2.5">
        <h3 className="font-display text-sm font-bold">{label}</h3>
        {entries.length > 0 && <span className="tabular text-xs text-text-2">{t.calories} kcal</span>}
        <div className="ml-auto flex items-center gap-0.5">
          {entries.length > 0 && (
            <IconButton label={`Save ${label.toLowerCase()} as a meal`} onClick={() => onSaveMeal(entries)}>
              <BookmarkPlus />
            </IconButton>
          )}
          <IconButton label={`Add to ${label.toLowerCase()}`} onClick={onAdd}>
            <Plus />
          </IconButton>
        </div>
      </div>
      {entries.length === 0 ? (
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <span className="text-xs text-text-2">Nothing logged.</span>
          {prev && prev.length > 0 && (
            <Button size="sm" variant="ghost" onClick={() => copyEntries(prev, date, meal)}>
              <Copy /> Copy yesterday’s {label.toLowerCase()} ({prev.length})
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-line">
          {entries.map((e) => (
            <li key={e.id}>
              <button type="button" onClick={() => onEdit(e)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-card-hover">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold">{e.name}</div>
                  <div className="text-xs text-text-2">
                    <span className="mr-2">{e.serving}</span>
                    <MacroLine n={e} />
                  </div>
                </div>
                <span className="tabular shrink-0 text-sm font-bold">{e.calories}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </Card>
  )
}

/* ------------------------------------------------------------------ edit entry */

function EditEntrySheet({ entry, onClose }: { entry: FoodEntry | null; onClose: () => void }) {
  const food = useLiveQuery(async () => (entry?.foodId ? ((await db.foods.get(entry.foodId)) ?? null) : null), [entry?.foodId])
  const [meal, setMeal] = useState<Meal>('snack')
  const [grams, setGrams] = useState<number | null>(null)
  const [serving, setServing] = useState('')
  const [manual, setManual] = useState({ calories: '', proteinG: '', carbsG: '', fatG: '', fiberG: '' })

  useEffect(() => {
    if (!entry) return
    setMeal(entry.meal)
    setGrams(entry.grams ?? null)
    setServing(entry.serving)
    setManual({
      calories: String(entry.calories),
      proteinG: String(entry.proteinG),
      carbsG: String(entry.carbsG),
      fatG: String(entry.fatG),
      fiberG: entry.fiberG == null ? '' : String(entry.fiberG),
    })
  }, [entry])

  if (!entry) return null
  const byGrams = Boolean(food && entry.grams)

  const submit = async () => {
    if (byGrams && food && grams) {
      const n = scale(food.per100g, grams)
      await save<FoodEntry>('food', { ...entry, meal, grams, serving, calories: n.calories, proteinG: n.proteinG, carbsG: n.carbsG, fatG: n.fatG, fiberG: n.fiberG })
    } else {
      const p = (s: string) => {
        const v = parseFloat(s)
        return Number.isFinite(v) && v >= 0 ? v : 0
      }
      await save<FoodEntry>('food', {
        ...entry,
        meal,
        calories: Math.round(p(manual.calories)),
        proteinG: p(manual.proteinG),
        carbsG: p(manual.carbsG),
        fatG: p(manual.fatG),
        fiberG: manual.fiberG.trim() ? p(manual.fiberG) : null,
      })
    }
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title="Edit entry"
      footer={
        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={async () => {
              await remove('food', entry.id)
              onClose()
            }}
          >
            <Trash2 /> Delete
          </Button>
          <Button variant="primary" className="flex-1" onClick={submit} disabled={byGrams && !grams}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <h3 className="font-display text-base font-bold">{entry.name}</h3>
        <Segmented label="Meal" value={meal} onChange={setMeal} options={MEALS} />
        {byGrams && food ? (
          <AmountPicker
            food={food}
            grams={grams}
            onChange={(g, s, c) => {
              setGrams(g)
              setServing(g ? (s ? `${c === 1 ? '' : `${c} × `}${s.label}` : `${g} g`) : '')
            }}
          />
        ) : (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {(
              [
                ['calories', 'Calories'],
                ['proteinG', 'Protein (g)'],
                ['carbsG', 'Carbs (g)'],
                ['fatG', 'Fat (g)'],
                ['fiberG', 'Fiber (g)'],
              ] as const
            ).map(([k, l]) => (
              <Field key={k} label={l}>
                {(id) => <Input id={id} inputMode="decimal" value={manual[k]} onChange={(e) => setManual((m) => ({ ...m, [k]: e.target.value }))} />}
              </Field>
            ))}
          </div>
        )}
      </div>
    </Sheet>
  )
}

/* ------------------------------------------------------------------ save as meal */

function SaveMealSheet({ items, onClose }: { items: FoodEntry[] | null; onClose: () => void }) {
  const [name, setName] = useState('')
  useEffect(() => setName(''), [items])
  if (!items) return null
  return (
    <Sheet
      open
      onClose={onClose}
      title="Save as meal"
      footer={
        <Button
          variant="primary"
          className="w-full"
          disabled={!name.trim()}
          onClick={async () => {
            await save<SavedMeal>('savedMeals', {
              id: uid(),
              name: name.trim(),
              items: items.map((e) => ({
                foodId: e.foodId ?? null,
                name: e.name,
                grams: e.grams ?? null,
                serving: e.serving,
                nutrients: { calories: e.calories, proteinG: e.proteinG, carbsG: e.carbsG, fatG: e.fatG, fiberG: e.fiberG },
              })),
            })
            onClose()
          }}
        >
          Save meal
        </Button>
      }
    >
      <div className="flex flex-col gap-3">
        <Field label="Meal name">{(id) => <Input id={id} autoFocus placeholder="e.g. Usual breakfast" value={name} onChange={(e) => setName(e.target.value)} />}</Field>
        <ul className="text-sm text-text-2">
          {items.map((i) => (
            <li key={i.id}>
              {i.name} · {i.serving} · {i.calories} kcal
            </li>
          ))}
        </ul>
      </div>
    </Sheet>
  )
}
