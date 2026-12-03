import { addDays, format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, ClipboardCheck, ListPlus, Plus, ShoppingCart, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Button, Card, IconButton, Input, Note, PageHeader, Sheet } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { dayKey, parseDay, weekDays } from '../../lib/dates'
import { logFood, MEALS, scale } from '../../lib/nutrition'
import type { Food, Meal, PlannedMeal } from '../../lib/types'
import { AmountPicker, MacroLine } from './AddFood'
import { addToGrocery } from './Grocery'

export function MealPlanPage() {
  const [anchor, setAnchor] = useState(dayKey())
  const days = useMemo(() => weekDays(parseDay(anchor)), [anchor])
  const plan = useLiveQuery(() => db.mealPlan.where('date').between(days[0], days[6], true, true).toArray(), [days])
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const [slot, setSlot] = useState<{ date: string; meal: Meal } | null>(null)
  const [status, setStatus] = useState<{ text: string; grocery?: boolean } | null>(null)

  const byId = useMemo(() => new Map((foods ?? []).map((f) => [f.id, f])), [foods])
  if (!plan || !foods) return null
  const myList = foods.filter((f) => f.onMyList)
  const today = dayKey()

  const toGrocery = async () => {
    const grams = new Map<string, number>()
    for (const p of plan) grams.set(p.foodId, (grams.get(p.foodId) ?? 0) + p.grams)
    const items = [...grams.entries()].flatMap(([id, g]) => {
      const f = byId.get(id)
      return f ? [{ name: f.name, qty: `${Math.round(g)} g`, category: f.category, foodId: f.id }] : []
    })
    const name = await addToGrocery(items)
    setStatus({ text: `Added ${items.length} food${items.length === 1 ? '' : 's'} to “${name}”.`, grocery: true })
  }

  const logSlot = async (date: string, meal: Meal) => {
    for (const p of plan.filter((x) => x.date === date && x.meal === meal)) {
      const f = byId.get(p.foodId)
      if (f) await logFood(f, p.grams, date, meal, `${p.grams} g`)
    }
    setStatus({ text: `Logged ${MEALS.find((m) => m.value === meal)!.label.toLowerCase()} for ${format(parseDay(date), 'EEE d')}.` })
  }

  return (
    <>
      <PageHeader
        title="Meal plan"
        subtitle={`Week of ${format(parseDay(days[0]), 'MMM d')}`}
        action={
          <Button variant="primary" onClick={toGrocery} disabled={!plan.length}>
            <ShoppingCart /> To grocery list
          </Button>
        }
      />
      <div className="mb-4 flex items-center gap-2">
        <IconButton label="Previous week" onClick={() => setAnchor(dayKey(addDays(parseDay(anchor), -7)))}>
          <ChevronLeft />
        </IconButton>
        <IconButton label="Next week" onClick={() => setAnchor(dayKey(addDays(parseDay(anchor), 7)))}>
          <ChevronRight />
        </IconButton>
        {!days.includes(today) && (
          <Button size="sm" variant="ghost" onClick={() => setAnchor(today)}>
            This week
          </Button>
        )}
        {status && (
          <p role="status" className="ml-auto text-xs text-text-2">
            {status.text}{' '}
            {status.grocery ? (
              <Link to="/nutrition/grocery" className="font-semibold text-accent-ink">
                Open list
              </Link>
            ) : null}
          </p>
        )}
      </div>

      {myList.length === 0 && (
        <div className="mb-4 flex items-start gap-3 rounded-xl border border-dashed border-line px-4 py-3">
          <ListPlus className="mt-0.5 size-5 shrink-0 text-accent-ink" />
          <p className="text-sm text-text-2">
            The planner only uses foods from <b className="text-text">your food list</b>, which is empty.{' '}
            <Link to="/nutrition/foods" className="font-semibold text-accent-ink">
              Add foods to your list
            </Link>{' '}
            to start planning.
          </p>
        </div>
      )}

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {days.map((d) => {
          const dayPlan = plan.filter((p) => p.date === d)
          const kcal = dayPlan.reduce((s, p) => s + (byId.get(p.foodId) ? scale(byId.get(p.foodId)!.per100g, p.grams).calories : 0), 0)
          return (
            <Card key={d} className="!p-0">
              <div className="flex items-baseline gap-2 border-b border-line px-4 py-2.5">
                <h2 className="font-display text-sm font-bold">{format(parseDay(d), 'EEEE')}</h2>
                <span className="text-xs text-text-2">{format(parseDay(d), 'MMM d')}</span>
                {d === today && <span className="text-[10px] font-bold uppercase text-accent-ink">Today</span>}
                {kcal > 0 && <span className="tabular ml-auto text-xs font-semibold">{kcal} kcal</span>}
              </div>
              <div className="divide-y divide-line">
                {MEALS.map((m) => {
                  const items = dayPlan.filter((p) => p.meal === m.value)
                  return (
                    <div key={m.value} className="px-4 py-2">
                      <div className="flex items-center gap-1">
                        <span className="text-xs font-semibold text-text-2">{m.label}</span>
                        <div className="ml-auto flex">
                          {items.length > 0 && d <= today && (
                            <IconButton label={`Log planned ${m.label.toLowerCase()} for ${d}`} onClick={() => logSlot(d, m.value)}>
                              <ClipboardCheck />
                            </IconButton>
                          )}
                          <IconButton label={`Plan ${m.label.toLowerCase()} for ${d}`} onClick={() => setSlot({ date: d, meal: m.value })} disabled={!myList.length}>
                            <Plus />
                          </IconButton>
                        </div>
                      </div>
                      {items.map((p) => {
                        const f = byId.get(p.foodId)
                        return (
                          <div key={p.id} className="flex items-center gap-2 text-sm">
                            <span className="min-w-0 flex-1 truncate">{f?.name ?? 'Deleted food'}</span>
                            <span className="tabular text-xs text-text-2">{p.grams} g</span>
                            <button type="button" aria-label={`Remove ${f?.name ?? 'item'}`} onClick={() => remove('mealPlan', p.id)} className="text-text-2 hover:text-text">
                              <X className="size-3.5" />
                            </button>
                          </div>
                        )
                      })}
                    </div>
                  )
                })}
              </div>
            </Card>
          )
        })}
      </div>

      <PlanSheet slot={slot} foods={myList} onClose={() => setSlot(null)} />
    </>
  )
}

function PlanSheet({ slot, foods, onClose }: { slot: { date: string; meal: Meal } | null; foods: Food[]; onClose: () => void }) {
  const [food, setFood] = useState<Food | null>(null)
  const [grams, setGrams] = useState<number | null>(100)
  const [q, setQ] = useState('')
  if (!slot) return null
  const close = () => {
    setFood(null)
    setGrams(100)
    setQ('')
    onClose()
  }
  const shown = foods.filter((f) => f.name.toLowerCase().includes(q.trim().toLowerCase())).sort((a, b) => a.name.localeCompare(b.name))
  return (
    <Sheet
      open
      onClose={close}
      title={`${MEALS.find((m) => m.value === slot.meal)!.label} · ${format(parseDay(slot.date), 'EEE, MMM d')}`}
      footer={
        food ? (
          <div className="flex gap-2">
            <Button onClick={() => setFood(null)}>Back</Button>
            <Button
              variant="primary"
              className="flex-1"
              disabled={!grams}
              onClick={async () => {
                await save<PlannedMeal>('mealPlan', { id: uid(), date: slot.date, meal: slot.meal, foodId: food.id, grams: grams! })
                close()
              }}
            >
              Add to plan
            </Button>
          </div>
        ) : undefined
      }
    >
      {food ? (
        <div className="flex flex-col gap-3">
          <h3 className="font-display font-bold">{food.name}</h3>
          <AmountPicker food={food} grams={grams} onChange={(g) => setGrams(g)} />
        </div>
      ) : (
        <div className="flex flex-col gap-3">
          <Note>Choose from your food list.</Note>
          {foods.length > 8 && <Input aria-label="Filter" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} />}
          <ul className="-mx-1 divide-y divide-line">
            {shown.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => setFood(f)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-card-hover">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{f.name}</div>
                    <MacroLine n={f.per100g} />
                  </div>
                  <span className="tabular text-xs text-text-2">{f.per100g.calories} kcal/100g</span>
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </Sheet>
  )
}
