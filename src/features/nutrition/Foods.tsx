import { useLiveQuery } from 'dexie-react-hooks'
import { ListPlus, Loader2, Pencil, Plus, Search, Sparkles, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Button, Card, cx, IconButton, Input, Note, PageHeader, Segmented, Sheet, Toggle } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { db, remove, save } from '../../lib/db'
import { dayKey } from '../../lib/dates'
import { analyzeLabel, foodFromResult, logFood, MEALS, servingText, type LabelAnalysis } from '../../lib/nutrition'
import type { Food, Meal, ServingOption } from '../../lib/types'
import { AmountPicker, DatabaseSearch, KindBadge, MacroLine } from './AddFood'
import { CustomFoodSheet } from './CustomFoodSheet'
import { LabelResult } from './LabelScan'

type Tab = 'list' | 'saved' | 'meals'

export function FoodsPage() {
  const foods = useLiveQuery(() => db.foods.toArray(), [])
  const meals = useLiveQuery(() => db.savedMeals.orderBy('name').toArray(), [])
  const [tab, setTab] = useState<Tab>('list')
  const [q, setQ] = useState('')
  const [open, setOpen] = useState<string | null>(null)
  const [searching, setSearching] = useState(false)
  const [custom, setCustom] = useState(false)

  const shown = useMemo(() => {
    const term = q.trim().toLowerCase()
    return (foods ?? [])
      .filter((f) => (tab === 'list' ? f.onMyList : true))
      .filter((f) => !term || f.name.toLowerCase().includes(term) || f.brand?.toLowerCase().includes(term))
      .sort((a, b) => a.name.localeCompare(b.name))
  }, [foods, q, tab])

  if (!foods || !meals) return null
  const listCount = foods.filter((f) => f.onMyList).length

  return (
    <>
      <PageHeader
        title="Foods"
        subtitle={`${listCount} on my food list · ${foods.length} saved`}
        action={
          <div className="flex gap-2">
            <Button onClick={() => setCustom(true)}>
              <Plus /> Custom
            </Button>
            <Button variant="primary" onClick={() => setSearching(true)}>
              <Search /> Search
            </Button>
          </div>
        }
      />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <div className="sm:w-96">
          <Segmented
            label="Show"
            value={tab}
            onChange={setTab}
            options={[
              { value: 'list', label: 'My food list' },
              { value: 'saved', label: 'All saved' },
              { value: 'meals', label: 'Saved meals' },
            ]}
          />
        </div>
        {tab !== 'meals' && foods.length > 0 && (
          <Input aria-label="Filter foods" placeholder="Filter" value={q} onChange={(e) => setQ(e.target.value)} className="sm:max-w-xs" />
        )}
      </div>

      {tab === 'meals' ? (
        meals.length === 0 ? (
          <Empty>No saved meals yet. On the food log, tap the bookmark on any meal to save it for one-tap logging.</Empty>
        ) : (
          <Card className="!p-0">
            <ul className="divide-y divide-line">
              {meals.map((m) => (
                <li key={m.id} className="flex items-center gap-3 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold">{m.name}</div>
                    <div className="truncate text-xs text-text-2">{m.items.map((i) => `${i.name} (${i.serving})`).join(' · ')}</div>
                  </div>
                  <span className="tabular text-sm font-bold">{Math.round(m.items.reduce((s, i) => s + i.nutrients.calories, 0))} kcal</span>
                  <IconButton
                    label={`Delete ${m.name}`}
                    onClick={async () => {
                      if (confirm(`Delete saved meal "${m.name}"? Logged entries are kept.`)) await remove('savedMeals', m.id)
                    }}
                  >
                    <Trash2 />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        )
      ) : tab === 'list' && listCount === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <ListPlus className="mx-auto mb-2 size-6 text-accent" />
          <h2 className="font-display font-bold">My food list is empty</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-2">
            Add the foods you want to eat. Ascend never fills this in for you, and the meal planner only uses foods from this list.
          </p>
          <div className="mt-4 flex justify-center gap-2">
            <Button variant="primary" onClick={() => setSearching(true)}>
              <Search /> Search foods
            </Button>
            <Button onClick={() => setCustom(true)}>
              <Plus /> Custom food
            </Button>
          </div>
        </div>
      ) : shown.length === 0 ? (
        <Empty>{q ? 'No foods match.' : 'Foods you log, save or create appear here.'}</Empty>
      ) : (
        <Card className="!p-0">
          <ul className="divide-y divide-line">
            {shown.map((f) => (
              <li key={f.id} className="flex items-center">
                <button type="button" onClick={() => setOpen(f.id)} className="flex min-w-0 flex-1 items-center gap-3 px-4 py-2.5 text-left hover:bg-card-hover">
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-semibold">{f.name}</div>
                    <div className="text-xs text-text-2">
                      {f.brand && <span className="mr-2">{f.brand}</span>}
                      <MacroLine n={f.per100g} />
                    </div>
                  </div>
                  <div className="shrink-0 text-right">
                    <div className="tabular text-sm font-bold">{f.per100g.calories}</div>
                    <div className="text-[10px] text-text-2">kcal/100g</div>
                  </div>
                </button>
                <IconButton
                  label={f.onMyList ? `Remove ${f.name} from my food list` : `Add ${f.name} to my food list`}
                  className="mr-2"
                  onClick={() => save<Food>('foods', { ...f, onMyList: !f.onMyList })}
                >
                  <ListPlus className={cx(f.onMyList && 'text-accent')} />
                </IconButton>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Sheet open={searching} onClose={() => setSearching(false)} title="Search foods">
        <DatabaseSearch
          action="Open"
          onPick={async (r) => {
            const f = await foodFromResult(r)
            setSearching(false)
            setOpen(f.id)
          }}
        />
      </Sheet>
      <CustomFoodSheet open={custom} onClose={() => setCustom(false)} onSaved={(f) => setOpen(f.id)} />
      <FoodDetailSheet id={open} onClose={() => setOpen(null)} />
    </>
  )
}

function Empty({ children }: { children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-dashed border-line p-6 text-center">
      <Note>{children}</Note>
    </div>
  )
}

/** Food detail: gram calculator, list/favourite toggles, log to today, ingredient explanation. */
export function FoodDetailSheet({ id, onClose }: { id: string | null; onClose: () => void }) {
  const food = useLiveQuery(async () => (id ? ((await db.foods.get(id)) ?? null) : null), [id])
  const auth = useAuth()
  const [grams, setGrams] = useState<number | null>(100)
  const [serving, setServing] = useState<{ s: ServingOption | null; c: number }>({ s: null, c: 1 })
  const [meal, setMeal] = useState<Meal>('snack')
  const [logged, setLogged] = useState(false)
  const [editing, setEditing] = useState(false)
  const [explain, setExplain] = useState<{ busy: boolean; error?: string; result?: LabelAnalysis }>({ busy: false })

  if (!id || !food) return null
  const reset = () => {
    setLogged(false)
    setExplain({ busy: false })
    setGrams(100)
    onClose()
  }

  return (
    <>
      <Sheet open={!editing} onClose={reset} title={food.name}>
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <KindBadge kind={food.kind} />
            {food.brand && <span className="text-xs text-text-2">{food.brand}</span>}
            <div className="ml-auto flex items-center">
              <IconButton label={food.favorite ? 'Unfavourite' : 'Favourite'} onClick={() => save<Food>('foods', { ...food, favorite: !food.favorite })}>
                <Star className={cx(food.favorite && 'fill-accent text-accent')} />
              </IconButton>
              <IconButton label="Edit food" onClick={() => setEditing(true)}>
                <Pencil />
              </IconButton>
              <IconButton
                label="Delete food"
                onClick={async () => {
                  if (!confirm(`Delete "${food.name}" from your foods? Past log entries are kept.`)) return
                  await remove('foods', food.id)
                  reset()
                }}
              >
                <Trash2 />
              </IconButton>
            </div>
          </div>
          <label className="flex items-center justify-between gap-3 rounded-lg border border-line px-3 py-2.5 text-sm">
            <span>
              <span className="font-semibold">On my food list</span>
              <span className="block text-xs text-text-2">Used by the meal planner</span>
            </span>
            <Toggle label="On my food list" checked={food.onMyList} onChange={(v) => save<Food>('foods', { ...food, onMyList: v })} />
          </label>

          <AmountPicker
            food={food}
            grams={grams}
            onChange={(g, s, c) => {
              setGrams(g)
              setServing({ s, c })
              setLogged(false)
            }}
          />
          <div className="flex flex-col gap-2 rounded-xl border border-line p-3">
            <Segmented label="Meal" value={meal} onChange={setMeal} options={MEALS} />
            <Button
              variant="primary"
              disabled={!grams}
              onClick={async () => {
                if (!grams) return
                await logFood(food, grams, dayKey(), meal, servingText(grams, serving.s, serving.c))
                setLogged(true)
              }}
            >
              <Plus /> Log to today
            </Button>
            {logged && (
              <p role="status" className="text-center text-xs text-text-2">
                Logged to today’s {meal}.
              </p>
            )}
          </div>

          {food.ingredients && (
            <div className="rounded-xl border border-line p-3">
              <h3 className="text-xs font-semibold uppercase tracking-wide text-text-2">Ingredients</h3>
              <p className="mt-1 text-sm leading-relaxed">{food.ingredients}</p>
              {!explain.result && (
                <Button
                  size="sm"
                  className="mt-3"
                  disabled={explain.busy || !auth.session}
                  onClick={async () => {
                    setExplain({ busy: true })
                    try {
                      setExplain({ busy: false, result: await analyzeLabel({ ingredientsText: food.ingredients!, productName: food.brand ? `${food.name} (${food.brand})` : food.name }) })
                    } catch (e) {
                      setExplain({ busy: false, error: e instanceof Error ? e.message : 'Failed.' })
                    }
                  }}
                >
                  {explain.busy ? <Loader2 className="animate-spin" /> : <Sparkles />} Explain these ingredients
                </Button>
              )}
              {!auth.session && <p className="mt-2 text-xs text-text-2">Sign in (Profile → Account) to get ingredients explained.</p>}
              {explain.error && <p className="mt-2 text-sm">{explain.error}</p>}
            </div>
          )}
          {explain.result && <LabelResult a={explain.result} />}
          <p className="text-xs text-text-2">
            Source:{' '}
            {food.source === 'usda' ? 'USDA FoodData Central' : food.source === 'label' ? 'your label photo (checked by you)' : 'entered by you'}
          </p>
        </div>
      </Sheet>
      <CustomFoodSheet open={editing} onClose={() => setEditing(false)} existing={food} />
    </>
  )
}
