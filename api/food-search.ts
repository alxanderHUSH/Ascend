/**
 * GET /api/food-search?q=banana&type=generic|branded|all
 *
 * Proxies USDA FoodData Central so the API key stays on the server, and
 * normalises every result to nutrients per 100 g plus serving options.
 * Set USDA_API_KEY in Vercel (free: https://fdc.nal.usda.gov/api-key-signup).
 */

const USDA = 'https://api.nal.usda.gov/fdc/v1/foods/search'

interface UsdaNutrient {
  nutrientId?: number
  nutrientNumber?: string
  unitName?: string
  value?: number
}
interface UsdaFood {
  fdcId: number
  description: string
  dataType: string
  brandOwner?: string
  brandName?: string
  ingredients?: string
  servingSize?: number
  servingSizeUnit?: string
  householdServingFullText?: string
  foodCategory?: string
  foodNutrients?: UsdaNutrient[]
  foodMeasures?: { disseminationText?: string; gramWeight?: number }[]
}

export interface FoodResult {
  sourceId: string
  name: string
  brand: string | null
  kind: 'generic' | 'branded'
  category: string | null
  per100g: {
    calories: number
    proteinG: number
    carbsG: number
    fatG: number
    fiberG: number | null
    sugarG: number | null
    sodiumMg: number | null
  }
  servings: { label: string; grams: number }[]
  ingredients: string | null
}

const round1 = (n: number) => Math.round(n * 10) / 10

function nutrient(f: UsdaFood, ...ids: number[]): number | null {
  for (const id of ids) {
    const n = f.foodNutrients?.find((x) => x.nutrientId === id)
    if (n && typeof n.value === 'number') {
      // Energy can come in kJ on some records.
      if (n.unitName?.toLowerCase() === 'kj') return n.value / 4.184
      return n.value
    }
  }
  return null
}

/** "BANANAS, RAW" → "Bananas, raw" */
function tidy(name: string): string {
  if (name !== name.toUpperCase()) return name
  const lower = name.toLowerCase()
  return lower.charAt(0).toUpperCase() + lower.slice(1)
}

export function normalise(f: UsdaFood): FoodResult | null {
  const protein = nutrient(f, 1003) ?? 0
  const fat = nutrient(f, 1004) ?? 0
  const carbs = nutrient(f, 1005, 1050) ?? 0
  // 1008 = Energy (kcal); Foundation foods often only report Atwater energy (2047/2048).
  let kcal = nutrient(f, 1008, 2047, 2048)
  if (kcal == null) {
    if (!protein && !fat && !carbs) return null
    kcal = protein * 4 + carbs * 4 + fat * 9
  }
  const branded = f.dataType === 'Branded'
  const servings: { label: string; grams: number }[] = []
  if (branded && f.servingSize && /^(g|grm|gm|ml|mlt)$/i.test(f.servingSizeUnit ?? '')) {
    const unit = /^m/i.test(f.servingSizeUnit ?? '') ? 'ml' : 'g'
    const house = f.householdServingFullText?.trim()
    servings.push({
      label: house ? `${house} (${round1(f.servingSize)} ${unit})` : `1 serving (${round1(f.servingSize)} ${unit})`,
      grams: round1(f.servingSize),
    })
  }
  for (const m of f.foodMeasures ?? []) {
    if (!m.gramWeight || !m.disseminationText || /quantity not specified/i.test(m.disseminationText)) continue
    if (servings.some((s) => s.label.startsWith(m.disseminationText!))) continue
    servings.push({ label: `${m.disseminationText} (${round1(m.gramWeight)} g)`, grams: round1(m.gramWeight) })
    if (servings.length >= 6) break
  }
  const brand = branded ? (f.brandName || f.brandOwner || null) : null
  return {
    sourceId: String(f.fdcId),
    name: tidy(f.description),
    brand: brand && brand === brand.toUpperCase() ? brand.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : brand,
    kind: branded ? 'branded' : 'generic',
    category: f.foodCategory ?? null,
    per100g: {
      calories: Math.round(kcal),
      proteinG: round1(protein),
      carbsG: round1(carbs),
      fatG: round1(fat),
      fiberG: (() => {
        const v = nutrient(f, 1079)
        return v == null ? null : round1(v)
      })(),
      sugarG: (() => {
        const v = nutrient(f, 2000, 1063)
        return v == null ? null : round1(v)
      })(),
      sodiumMg: (() => {
        const v = nutrient(f, 1093)
        return v == null ? null : Math.round(v)
      })(),
    },
    servings,
    ingredients: f.ingredients?.trim() || null,
  }
}

const json = (body: unknown, status = 200, cache = false) =>
  new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json',
      'cache-control': cache ? 'public, s-maxage=86400, stale-while-revalidate=604800' : 'no-store',
    },
  })

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const q = (url.searchParams.get('q') ?? '').trim().slice(0, 100)
  const type = url.searchParams.get('type') ?? 'all'
  if (q.length < 2) return json({ error: 'Type at least 2 characters.' }, 400)

  const dataType =
    type === 'generic' ? 'Foundation,SR Legacy' : type === 'branded' ? 'Branded' : 'Foundation,SR Legacy,Branded'
  const params = new URLSearchParams({
    query: q,
    dataType,
    pageSize: '40',
  })
  // Prefer generic (whole) foods first.
  if (type === 'all') params.set('sortBy', 'dataType.keyword')

  // Tolerate copy/paste artefacts around the key (quotes, spaces, line breaks).
  const ownKey = (process.env.USDA_API_KEY ?? '').trim().replace(/^["']+|["']+$/g, '').trim()
  const query = (key: string) =>
    fetch(`${USDA}?${params}`, { headers: { 'X-Api-Key': key }, signal: AbortSignal.timeout(12000) })

  let res: Response
  try {
    res = await query(ownKey || 'DEMO_KEY')
    // An invalid or not-yet-activated key gets 403: keep search working on the shared demo key.
    if (res.status === 403 && ownKey) {
      console.warn('USDA rejected USDA_API_KEY (403); falling back to DEMO_KEY')
      res = await query('DEMO_KEY')
    }
  } catch {
    return json({ error: 'The food database did not respond. Try again in a moment.' }, 502)
  }
  if (res.status === 429)
    return json({ error: 'The food database is busy (rate limit). Try again in a minute.' }, 503)
  if (!res.ok) return json({ error: `The food database returned an error (${res.status}).` }, 502)

  const data = (await res.json()) as { foods?: UsdaFood[] }
  const seen = new Set<string>()
  const results: FoodResult[] = []
  // Foundation (minimally processed reference foods) → SR Legacy → Branded; stable within each.
  const rank = (t: string) => (t === 'Foundation' ? 0 : t === 'Branded' ? 2 : 1)
  const foods = [...(data.foods ?? [])].sort((a, b) => rank(a.dataType) - rank(b.dataType))
  for (const f of foods) {
    const r = normalise(f)
    if (!r) continue
    const key = `${r.name}|${r.brand ?? ''}`.toLowerCase()
    if (seen.has(key)) continue
    seen.add(key)
    results.push(r)
  }
  return json({ results: results.slice(0, 30) }, 200, true)
}
