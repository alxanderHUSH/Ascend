import { useEffect, useState } from 'react'
import { Button, Field, Input, Segmented, Sheet } from '../../components/ui'
import { save, uid } from '../../lib/db'
import { GROCERY_CATEGORIES, guessCategory, toPer100 } from '../../lib/nutrition'
import type { Food, GroceryCategory, Nutrients } from '../../lib/types'

export interface CustomFoodPrefill {
  name?: string
  brand?: string | null
  servingLabel?: string | null
  servingGrams?: number | null
  perServing?: Partial<Record<keyof Nutrients, number | null>>
  ingredients?: string | null
}

const FIELDS: { key: keyof Nutrients; label: string; required?: boolean }[] = [
  { key: 'calories', label: 'Calories (kcal)', required: true },
  { key: 'proteinG', label: 'Protein (g)', required: true },
  { key: 'carbsG', label: 'Carbs (g)', required: true },
  { key: 'fatG', label: 'Fat (g)', required: true },
  { key: 'fiberG', label: 'Fiber (g)' },
  { key: 'sugarG', label: 'Sugar (g)' },
  { key: 'sodiumMg', label: 'Sodium (mg)' },
]

const str = (n: number | null | undefined) => (n == null ? '' : String(n))
const parse = (s: string) => {
  const v = parseFloat(s.replace(',', '.'))
  return Number.isFinite(v) && v >= 0 ? v : null
}

/** Create or edit a food by hand (e.g. from a label or a recipe). Values can be entered per serving or per 100 g. */
export function CustomFoodSheet({
  open,
  onClose,
  onSaved,
  existing,
  prefill,
}: {
  open: boolean
  onClose: () => void
  onSaved?: (f: Food) => void
  existing?: Food
  prefill?: CustomFoodPrefill
}) {
  const [name, setName] = useState('')
  const [brand, setBrand] = useState('')
  const [basis, setBasis] = useState<'serving' | '100g'>('serving')
  const [servingLabel, setServingLabel] = useState('')
  const [servingGrams, setServingGrams] = useState('')
  const [vals, setVals] = useState<Record<string, string>>({})
  const [category, setCategory] = useState<GroceryCategory>('Other')
  const [onMyList, setOnMyList] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (existing) {
      setName(existing.name)
      setBrand(existing.brand ?? '')
      setBasis('100g')
      setServingLabel(existing.servings[0]?.label ?? '')
      setServingGrams(str(existing.servings[0]?.grams))
      setVals(Object.fromEntries(FIELDS.map((f) => [f.key, str(existing.per100g[f.key])])))
      setCategory(existing.category)
      setOnMyList(existing.onMyList)
    } else {
      setName(prefill?.name ?? '')
      setBrand(prefill?.brand ?? '')
      setBasis('serving')
      setServingLabel(prefill?.servingLabel ?? '')
      setServingGrams(str(prefill?.servingGrams))
      setVals(Object.fromEntries(FIELDS.map((f) => [f.key, str(prefill?.perServing?.[f.key])])))
      setCategory(prefill?.name ? guessCategory(prefill.name) : 'Other')
      setOnMyList(false)
    }
  }, [open, existing, prefill])

  const submit = async () => {
    const grams = parse(servingGrams)
    if (!name.trim()) return setError('Give the food a name.')
    if (basis === 'serving' && !grams) return setError('Enter the serving size in grams so any amount can be calculated.')
    const n = Object.fromEntries(FIELDS.map((f) => [f.key, parse(vals[f.key] ?? '')])) as Record<keyof Nutrients, number | null>
    if (FIELDS.some((f) => f.required && n[f.key] == null)) return setError('Calories, protein, carbs and fat are needed (use 0 if none).')
    const entered: Nutrients = {
      calories: n.calories!,
      proteinG: n.proteinG!,
      carbsG: n.carbsG!,
      fatG: n.fatG!,
      fiberG: n.fiberG,
      sugarG: n.sugarG,
      sodiumMg: n.sodiumMg,
    }
    const per100g = basis === 'serving' ? toPer100(entered, grams!) : entered
    const servings = grams ? [{ label: servingLabel.trim() ? `${servingLabel.trim()} (${grams} g)` : `1 serving (${grams} g)`, grams }] : []
    const food = await save<Food>('foods', {
      ...(existing ?? {
        id: uid(),
        source: prefill ? 'label' : 'custom',
        sourceId: null,
        kind: 'custom',
        favorite: false,
        lastUsedAt: null,
        ingredients: prefill?.ingredients ?? null,
      }),
      name: name.trim(),
      brand: brand.trim() || null,
      per100g,
      servings: existing && !grams ? existing.servings : servings,
      category,
      onMyList,
    } as Food)
    onSaved?.(food)
    onClose()
  }

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={existing ? 'Edit food' : 'Custom food'}
      footer={
        <div className="flex flex-col gap-2">
          {error && <p role="alert" className="text-sm text-accent-ink">{error}</p>}
          <Button variant="primary" onClick={submit}>
            Save food
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">{(id) => <Input id={id} value={name} onChange={(e) => setName(e.target.value)} />}</Field>
          <Field label="Brand (optional)">{(id) => <Input id={id} value={brand} onChange={(e) => setBrand(e.target.value)} />}</Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Serving name">{(id) => <Input id={id} placeholder="e.g. 1 bar" value={servingLabel} onChange={(e) => setServingLabel(e.target.value)} />}</Field>
          <Field label="Serving size (g)">{(id) => <Input id={id} inputMode="decimal" value={servingGrams} onChange={(e) => setServingGrams(e.target.value)} />}</Field>
        </div>
        <Segmented
          label="Values are"
          value={basis}
          onChange={setBasis}
          options={[
            { value: 'serving', label: 'Per serving' },
            { value: '100g', label: 'Per 100 g' },
          ]}
        />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          {FIELDS.map((f) => (
            <Field key={f.key} label={f.label}>
              {(id) => (
                <Input
                  id={id}
                  inputMode="decimal"
                  placeholder={f.required ? '' : 'Optional'}
                  value={vals[f.key] ?? ''}
                  onChange={(e) => setVals((v) => ({ ...v, [f.key]: e.target.value }))}
                />
              )}
            </Field>
          ))}
        </div>
        <Field label="Grocery aisle">
          {(id) => (
            <select id={id} value={category} onChange={(e) => setCategory(e.target.value as GroceryCategory)} className="h-10 rounded-lg border border-line bg-bg px-2 text-sm">
              {GROCERY_CATEGORIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </select>
          )}
        </Field>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={onMyList} onChange={(e) => setOnMyList(e.target.checked)} className="size-4 accent-[var(--accent)]" />
          Add to my food list
        </label>
      </div>
    </Sheet>
  )
}
