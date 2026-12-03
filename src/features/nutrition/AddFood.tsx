import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, Check, ListPlus, Loader2, Plus, Search, Star } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, cx, Field, Input, Note, Segmented, Sheet } from '../../components/ui'
import { db, save, uid } from '../../lib/db'
import {
  foodFromResult,
  logFood,
  MEALS,
  scale,
  searchFoodDatabase,
  servingText,
  type FoodResult,
} from '../../lib/nutrition'
import type { Food, FoodEntry, Meal, Nutrients, SavedMeal, ServingOption } from '../../lib/types'
import { CustomFoodSheet } from './CustomFoodSheet'

/* ------------------------------------------------------------------ macros row */

export function MacroLine({ n, className }: { n: Nutrients; className?: string }) {
  return (
    <span className={cx('tabular text-xs text-text-2', className)}>
      P {Math.round(n.proteinG)} · C {Math.round(n.carbsG)} · F {Math.round(n.fatG)}
      {n.fiberG != null ? ` · Fib ${Math.round(n.fiberG)}` : ''}
    </span>
  )
}

export function KindBadge({ kind }: { kind: Food['kind'] | FoodResult['kind'] }) {
  return (
    <span
      className={cx(
        'rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
        kind === 'generic' ? 'bg-accent-soft text-accent-ink' : 'bg-bg-2 text-text-2 border border-line',
      )}
    >
      {kind === 'generic' ? 'Whole / generic' : kind === 'branded' ? 'Packaged' : 'Custom'}
    </span>
  )
}

/* ------------------------------------------------------------------ amount calculator */

/**
 * Gram calculator: type any amount (or pick a serving) and see calories and macros live.
 * Used when logging, on the food detail sheet and in the meal planner.
 */
export function AmountPicker({
  food,
  grams,
  onChange,
}: {
  food: Pick<Food, 'per100g' | 'servings' | 'name'>
  grams: number | null
  onChange: (grams: number | null, serving: ServingOption | null, count: number) => void
}) {
  const [mode, setMode] = useState<'g' | number>('g')
  const [text, setText] = useState(grams != null ? String(grams) : '')
  const serving = typeof mode === 'number' ? food.servings[mode] : null

  const commit = (t: string, m: 'g' | number) => {
    setText(t)
    const v = parseFloat(t.replace(',', '.'))
    if (!Number.isFinite(v) || v <= 0) return onChange(null, null, 0)
    if (m === 'g') onChange(v, null, 1)
    else onChange(Math.round(v * food.servings[m].grams * 10) / 10, food.servings[m], v)
  }

  const n = grams ? scale(food.per100g, grams) : null
  return (
    <div className="flex flex-col gap-3">
      <div className="flex gap-2">
        <Field label={serving ? 'Servings' : 'Amount (grams)'}>
          {(id) => (
            <Input
              id={id}
              inputMode="decimal"
              autoFocus
              value={text}
              onChange={(e) => commit(e.target.value, mode)}
              className="w-28 text-lg font-semibold tabular"
            />
          )}
        </Field>
        <Field label="Unit">
          {(id) => (
            <select
              id={id}
              value={String(mode)}
              onChange={(e) => {
                const m = e.target.value === 'g' ? 'g' : Number(e.target.value)
                setMode(m)
                commit(m === 'g' ? String(grams ?? 100) : '1', m)
              }}
              className="h-10 w-full min-w-0 rounded-lg border border-line bg-bg px-2 text-sm"
            >
              <option value="g">grams</option>
              {food.servings.map((s, i) => (
                <option key={i} value={i}>
                  {s.label}
                </option>
              ))}
            </select>
          )}
        </Field>
      </div>
      {!serving && (
        <div className="flex flex-wrap gap-1.5">
          {[25, 50, 100, 150, 200, 250].map((g) => (
            <button
              key={g}
              type="button"
              onClick={() => commit(String(g), 'g')}
              className={cx(
                'rounded-full border px-3 py-1 text-xs font-semibold',
                grams === g ? 'border-accent bg-accent text-on-accent' : 'border-line text-text-2 hover:text-text',
              )}
            >
              {g} g
            </button>
          ))}
        </div>
      )}
      <div className="grid grid-cols-5 gap-2 rounded-xl border border-line bg-card p-3 text-center" aria-live="polite">
        <Cell label="kcal" v={n ? n.calories : null} big />
        <Cell label="Protein" v={n?.proteinG} />
        <Cell label="Carbs" v={n?.carbsG} />
        <Cell label="Fat" v={n?.fatG} />
        <Cell label="Fiber" v={n?.fiberG} />
      </div>
      <p className="text-xs text-text-2">
        {grams ? `${Math.round(grams * 10) / 10} g · ` : ''}Per 100 g: {food.per100g.calories} kcal, P {food.per100g.proteinG} · C {food.per100g.carbsG} · F{' '}
        {food.per100g.fatG}
      </p>
    </div>
  )
}

function Cell({ label, v, big }: { label: string; v: number | null | undefined; big?: boolean }) {
  return (
    <div>
      <div className={cx('font-display tabular font-bold', big ? 'text-xl text-accent-ink' : 'text-base')}>
        {v == null ? '–' : big ? v : Math.round(v * 10) / 10}
      </div>
      <div className="text-[10px] text-text-2">{label}{!big && v != null ? ' g' : ''}</div>
    </div>
  )
}

/* ------------------------------------------------------------------ add food sheet */

type Tab = 'search' | 'mine' | 'meals'
type Picked = { food: Food } | { result: FoodResult }

export function AddFoodSheet({ open, onClose, date, meal: initialMeal }: { open: boolean; onClose: () => void; date: string; meal: Meal }) {
  const [tab, setTab] = useState<Tab>('mine')
  const [meal, setMeal] = useState<Meal>(initialMeal)
  const [picked, setPicked] = useState<Picked | null>(null)
  const [custom, setCustom] = useState(false)
  const [added, setAdded] = useState<string | null>(null)

  useEffect(() => {
    if (open) {
      setMeal(initialMeal)
      setPicked(null)
      setAdded(null)
    }
  }, [open, initialMeal])

  const pickedFood: Pick<Food, 'per100g' | 'servings' | 'name'> | null = picked
    ? 'food' in picked
      ? picked.food
      : picked.result
    : null

  return (
    <>
      <Sheet open={open && !custom} onClose={onClose} title={picked ? 'How much?' : 'Add food'}>
        <div className="mb-3">
          <Segmented label="Meal" value={meal} onChange={setMeal} options={MEALS} />
        </div>
        {picked && pickedFood ? (
          <AmountStep
            picked={picked}
            food={pickedFood}
            onBack={() => setPicked(null)}
            onAdd={async (grams, serving, count) => {
              const food = 'food' in picked ? picked.food : await foodFromResult(picked.result)
              await logFood(food, grams, date, meal, servingText(grams, serving, count))
              setAdded(food.name)
              setPicked(null)
            }}
          />
        ) : (
          <>
            {added && (
              <p role="status" className="mb-3 flex items-center gap-2 rounded-lg bg-accent-soft px-3 py-2 text-sm">
                <Check className="size-4 text-accent-ink" /> Added {added}. Add another or close.
              </p>
            )}
            <div className="mb-3">
              <Segmented
                label="Source"
                value={tab}
                onChange={setTab}
                options={[
                  { value: 'mine', label: 'My foods' },
                  { value: 'search', label: 'Search database' },
                  { value: 'meals', label: 'Saved meals' },
                ]}
              />
            </div>
            {tab === 'search' && <DatabaseSearch onPick={(r) => setPicked({ result: r })} />}
            {tab === 'mine' && <MyFoods onPick={(f) => setPicked({ food: f })} onCustom={() => setCustom(true)} onSearch={() => setTab('search')} />}
            {tab === 'meals' && <SavedMeals date={date} meal={meal} onAdded={(name) => setAdded(name)} />}
          </>
        )}
      </Sheet>
      <CustomFoodSheet
        open={custom}
        onClose={() => setCustom(false)}
        onSaved={(f) => {
          setCustom(false)
          setPicked({ food: f })
        }}
      />
    </>
  )
}

function AmountStep({
  picked,
  food,
  onBack,
  onAdd,
}: {
  picked: Picked
  food: Pick<Food, 'per100g' | 'servings' | 'name'>
  onBack: () => void
  onAdd: (grams: number, serving: ServingOption | null, count: number) => Promise<void>
}) {
  const [grams, setGrams] = useState<number | null>(100)
  const [serving, setServing] = useState<ServingOption | null>(null)
  const [count, setCount] = useState(1)
  const [busy, setBusy] = useState(false)
  const brand = 'food' in picked ? picked.food.brand : picked.result.brand
  const kind = 'food' in picked ? picked.food.kind : picked.result.kind
  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={onBack} className="inline-flex items-center gap-1 self-start text-sm font-semibold text-text-2 hover:text-text">
        <ArrowLeft className="size-4" /> Back
      </button>
      <div>
        <h3 className="font-display text-lg font-bold leading-tight">{food.name}</h3>
        <div className="mt-1 flex flex-wrap items-center gap-2">
          <KindBadge kind={kind} />
          {brand && <span className="text-xs text-text-2">{brand}</span>}
        </div>
      </div>
      <AmountPicker
        food={food}
        grams={grams}
        onChange={(g, s, c) => {
          setGrams(g)
          setServing(s)
          setCount(c)
        }}
      />
      <Button
        variant="primary"
        disabled={!grams || busy}
        onClick={async () => {
          if (!grams) return
          setBusy(true)
          try {
            await onAdd(grams, serving, count)
          } finally {
            setBusy(false)
          }
        }}
      >
        <Plus /> Add to log
      </Button>
    </div>
  )
}

/* ------------------------------------------------------------------ database search */

export function DatabaseSearch({ onPick, action = 'Add' }: { onPick: (r: FoodResult) => void; action?: string }) {
  const [q, setQ] = useState('')
  const [type, setType] = useState<'generic' | 'branded'>('generic')
  const [state, setState] = useState<{ loading: boolean; error: string | null; results: FoodResult[] | null }>({
    loading: false,
    error: null,
    results: null,
  })

  useEffect(() => {
    const term = q.trim()
    if (term.length < 2) {
      setState({ loading: false, error: null, results: null })
      return
    }
    const ctl = new AbortController()
    setState((s) => ({ ...s, loading: true, error: null }))
    const t = setTimeout(() => {
      searchFoodDatabase(term, type, ctl.signal)
        .then((results) => setState({ loading: false, error: null, results }))
        .catch((e: Error) => {
          if (e.name !== 'AbortError') setState({ loading: false, error: e.message, results: null })
        })
    }, 400)
    return () => {
      clearTimeout(t)
      ctl.abort()
    }
  }, [q, type])

  return (
    <div className="flex flex-col gap-3">
      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-2" />
        <Input
          aria-label="Search the food database"
          placeholder="e.g. chicken breast, oats, banana"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="pl-9"
          autoFocus
        />
        {state.loading && <Loader2 className="absolute right-3 top-1/2 size-4 -translate-y-1/2 animate-spin text-text-2" />}
      </div>
      <Segmented
        label="Food type"
        value={type}
        onChange={setType}
        options={[
          { value: 'generic', label: 'Whole & generic' },
          { value: 'branded', label: 'Packaged / brands' },
        ]}
      />
      {state.error && <p className="rounded-lg border border-line px-3 py-2 text-sm text-text-2">{state.error}</p>}
      {state.results && state.results.length === 0 && <Note>No matches. Try a simpler word, or the other food type.</Note>}
      {!state.results && !state.error && (
        <Note>Search over 300,000 foods from USDA FoodData Central. Values are per 100 g; you choose the amount next.</Note>
      )}
      {state.results && state.results.length > 0 && (
        <ul className="-mx-1 divide-y divide-line">
          {state.results.map((r) => (
            <li key={r.sourceId}>
              <button
                type="button"
                onClick={() => onPick(r)}
                aria-label={`${action} ${r.name}`}
                className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-card-hover"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-sm font-semibold leading-snug">{r.name}</div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-text-2">
                    {r.brand && <span className="truncate">{r.brand}</span>}
                    <MacroLine n={r.per100g} />
                  </div>
                </div>
                <div className="shrink-0 text-right">
                  <div className="font-display tabular text-sm font-bold">{r.per100g.calories}</div>
                  <div className="text-[10px] text-text-2">kcal/100g</div>
                </div>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ my foods */

function MyFoods({ onPick, onCustom, onSearch }: { onPick: (f: Food) => void; onCustom: () => void; onSearch: () => void }) {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const [q, setQ] = useState('')
  const list = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (foods ?? [])
      .filter((f) => !term || f.name.toLowerCase().includes(term) || f.brand?.toLowerCase().includes(term))
      .sort((a, b) => Number(b.onMyList) - Number(a.onMyList) || Number(b.favorite) - Number(a.favorite) || (b.lastUsedAt ?? 0) - (a.lastUsedAt ?? 0))
  }, [foods, q])
  if (!foods) return null
  return (
    <div className="flex flex-col gap-3">
      {foods.length > 0 && (
        <Input aria-label="Filter my foods" placeholder="Filter my foods" value={q} onChange={(e) => setQ(e.target.value)} />
      )}
      {foods.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-4 text-center">
          <Note>Foods you log, save or create appear here for quick re-use.</Note>
          <div className="mt-3 flex justify-center gap-2">
            <Button size="sm" variant="primary" onClick={onSearch}>
              <Search /> Search database
            </Button>
            <Button size="sm" onClick={onCustom}>
              <Plus /> Custom food
            </Button>
          </div>
        </div>
      ) : (
        <>
          <ul className="-mx-1 divide-y divide-line">
            {list.map((f) => (
              <li key={f.id}>
                <button type="button" onClick={() => onPick(f)} className="flex w-full items-center gap-3 rounded-lg px-1 py-2.5 text-left hover:bg-card-hover">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-1.5 text-sm font-semibold">
                      {f.onMyList && <ListPlus className="size-3.5 shrink-0 text-accent-ink" aria-label="On my food list" />}
                      {f.favorite && <Star className="size-3.5 shrink-0 fill-accent text-accent-ink" aria-label="Favourite" />}
                      <span className="truncate">{f.name}</span>
                    </div>
                    <div className="mt-0.5 text-xs text-text-2">
                      {f.brand && <span className="mr-2">{f.brand}</span>}
                      <MacroLine n={f.per100g} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="font-display tabular text-sm font-bold">{f.per100g.calories}</div>
                    <div className="text-[10px] text-text-2">kcal/100g</div>
                  </div>
                </button>
              </li>
            ))}
          </ul>
          <Button size="sm" onClick={onCustom} className="self-start">
            <Plus /> Custom food
          </Button>
        </>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ saved meals */

function SavedMeals({ date, meal, onAdded }: { date: string; meal: Meal; onAdded: (name: string) => void }) {
  const meals = useLiveQuery(() => db.savedMeals.orderBy('name').toArray(), [])
  if (!meals) return null
  if (!meals.length)
    return <Note>No saved meals yet. On the food log, use “Save as meal” on any meal you eat often.</Note>
  return (
    <ul className="-mx-1 divide-y divide-line">
      {meals.map((m) => {
        const kcal = m.items.reduce((s, i) => s + i.nutrients.calories, 0)
        return (
          <li key={m.id} className="flex items-center gap-3 px-1 py-2.5">
            <div className="min-w-0 flex-1">
              <div className="truncate text-sm font-semibold">{m.name}</div>
              <div className="truncate text-xs text-text-2">{m.items.map((i) => i.name).join(' · ')}</div>
            </div>
            <span className="tabular text-sm font-bold">{Math.round(kcal)} kcal</span>
            <Button size="sm" variant="primary" aria-label={`Add ${m.name}`} onClick={async () => {
              await logSavedMeal(m, date, meal)
              onAdded(m.name)
            }}>
              <Plus /> Add
            </Button>
          </li>
        )
      })}
    </ul>
  )
}

export async function logSavedMeal(m: SavedMeal, date: string, meal: Meal) {
  for (const i of m.items) {
    await save<FoodEntry>('food', {
      id: uid(),
      date,
      meal,
      name: i.name,
      serving: i.serving,
      calories: i.nutrients.calories,
      proteinG: i.nutrients.proteinG,
      carbsG: i.nutrients.carbsG,
      fatG: i.nutrients.fatG,
      fiberG: i.nutrients.fiberG,
      foodId: i.foodId,
      grams: i.grams,
    })
  }
}
