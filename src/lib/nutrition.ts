import { useLiveQuery } from 'dexie-react-hooks'
import { db, save, uid } from './db'
import type { Food, FoodEntry, GroceryCategory, Meal, Nutrients, ServingOption } from './types'

export const MEALS: { value: Meal; label: string }[] = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'dinner', label: 'Dinner' },
  { value: 'snack', label: 'Snacks' },
]

export const GROCERY_CATEGORIES: GroceryCategory[] = [
  'Produce',
  'Meat & seafood',
  'Dairy & eggs',
  'Grains & bread',
  'Pantry',
  'Frozen',
  'Drinks',
  'Other',
]

export const ZERO: Nutrients = { calories: 0, proteinG: 0, carbsG: 0, fatG: 0, fiberG: 0 }

const r1 = (n: number) => Math.round(n * 10) / 10

/** Nutrients for `grams` of a food stored per 100 g. */
export function scale(per100g: Nutrients, grams: number): Nutrients {
  const f = grams / 100
  return {
    calories: Math.round(per100g.calories * f),
    proteinG: r1(per100g.proteinG * f),
    carbsG: r1(per100g.carbsG * f),
    fatG: r1(per100g.fatG * f),
    fiberG: per100g.fiberG == null ? null : r1(per100g.fiberG * f),
    sugarG: per100g.sugarG == null ? null : r1(per100g.sugarG * f),
    sodiumMg: per100g.sodiumMg == null ? null : Math.round(per100g.sodiumMg * f),
  }
}

/** Convert values printed for one serving of `grams` into per-100 g. */
export function toPer100(n: Nutrients, grams: number): Nutrients {
  return scale(n, (100 / grams) * 100)
}

export function sum(list: Pick<Nutrients, 'calories' | 'proteinG' | 'carbsG' | 'fatG' | 'fiberG'>[]): Nutrients {
  let fiberSeen = false
  const t = list.reduce(
    (a, n) => {
      if (n.fiberG != null) fiberSeen = true
      return {
        calories: a.calories + n.calories,
        proteinG: a.proteinG + n.proteinG,
        carbsG: a.carbsG + n.carbsG,
        fatG: a.fatG + n.fatG,
        fiberG: (a.fiberG ?? 0) + (n.fiberG ?? 0),
      }
    },
    { ...ZERO },
  )
  return { calories: Math.round(t.calories), proteinG: r1(t.proteinG), carbsG: r1(t.carbsG), fatG: r1(t.fatG), fiberG: fiberSeen ? r1(t.fiberG ?? 0) : null }
}

export const fmtG = (n: number | null | undefined) => (n == null ? '–' : `${r1(n)} g`)

/** Guess a grocery aisle from the USDA category or name. Only a default; the user can change it. */
export function guessCategory(name: string, usdaCategory?: string | null): GroceryCategory {
  const s = `${usdaCategory ?? ''} ${name}`.toLowerCase()
  if (/fruit|vegetable|produce|lettuce|spinach|apple|banana|berr|tomato|onion|potato|pepper|avocado|carrot|broccoli|herb|garlic/.test(s)) return 'Produce'
  if (/beef|pork|chicken|turkey|poultry|fish|seafood|salmon|tuna|shrimp|lamb|meat|sausage/.test(s)) return 'Meat & seafood'
  if (/milk|dairy|egg|cheese|yogurt|yoghurt|butter|cream/.test(s)) return 'Dairy & eggs'
  if (/bread|cereal|grain|rice|oat|pasta|flour|tortilla|bagel|baked/.test(s)) return 'Grains & bread'
  if (/frozen/.test(s)) return 'Frozen'
  if (/beverage|drink|juice|coffee|tea|water|soda/.test(s)) return 'Drinks'
  if (/legume|bean|lentil|nut|seed|oil|spice|sauce|soup|snack|sweet|honey|sugar|condiment|canned/.test(s)) return 'Pantry'
  return 'Other'
}

// ---------------------------------------------------------------- queries

export function useDayFood(date: string) {
  return useLiveQuery(() => db.food.where('date').equals(date).sortBy('createdAt'), [date])
}

export function useFoods() {
  return useLiveQuery(() => db.foods.toArray(), [])
}

// ---------------------------------------------------------------- writes

export interface FoodResult {
  sourceId: string
  name: string
  brand: string | null
  kind: 'generic' | 'branded'
  category: string | null
  per100g: Nutrients
  servings: ServingOption[]
  ingredients: string | null
}

/** Save a database result as a local Food (or return the existing copy). */
export async function foodFromResult(r: FoodResult): Promise<Food> {
  const existing = await db.foods.where('sourceId').equals(r.sourceId).first()
  if (existing) return existing
  return save<Food>('foods', {
    id: uid(),
    name: r.name,
    brand: r.brand,
    source: 'usda',
    sourceId: r.sourceId,
    kind: r.kind,
    per100g: r.per100g,
    servings: r.servings,
    ingredients: r.ingredients,
    onMyList: false,
    favorite: false,
    category: guessCategory(r.name, r.category),
    lastUsedAt: null,
  })
}

export function servingText(grams: number, serving?: ServingOption | null, count = 1): string {
  if (serving) return `${count === 1 ? '' : `${r1(count)} × `}${serving.label}`
  return `${r1(grams)} g`
}

export async function logFood(food: Food, grams: number, date: string, meal: Meal, serving: string): Promise<FoodEntry> {
  const n = scale(food.per100g, grams)
  await save<Food>('foods', { ...food, lastUsedAt: Date.now() })
  return save<FoodEntry>('food', {
    id: uid(),
    date,
    meal,
    name: food.brand ? `${food.name} (${food.brand})` : food.name,
    serving,
    calories: n.calories,
    proteinG: n.proteinG,
    carbsG: n.carbsG,
    fatG: n.fatG,
    fiberG: n.fiberG,
    foodId: food.id,
    grams,
  })
}

/** Copy entries (e.g. yesterday's breakfast) to another day/meal as new entries. */
export async function copyEntries(entries: FoodEntry[], date: string, meal: Meal) {
  for (const e of entries) {
    await save<FoodEntry>('food', { ...e, id: uid(), date, meal, createdAt: undefined })
  }
}

// ---------------------------------------------------------------- server calls

export async function searchFoodDatabase(q: string, type: 'all' | 'generic' | 'branded', signal?: AbortSignal): Promise<FoodResult[]> {
  let res: Response
  try {
    res = await fetch(`/api/food-search?q=${encodeURIComponent(q)}&type=${type}`, { signal })
  } catch (e) {
    if ((e as Error).name === 'AbortError') throw e
    throw new Error(navigator.onLine ? 'Could not reach the food database.' : 'You are offline. Your saved foods still work.')
  }
  const data = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(data.error ?? `Search failed (${res.status}).`)
  return data.results as FoodResult[]
}
