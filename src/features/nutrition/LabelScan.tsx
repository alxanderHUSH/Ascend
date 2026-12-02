import { Camera, ImageUp, Info, Loader2, RotateCcw, Save, Sparkles } from 'lucide-react'
import { useRef, useState } from 'react'
import { Button, Card, CardHeader, cx, Note, PageHeader } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { cloudConfigured } from '../../lib/supabase'
import { analyzeLabel, prepareImage, type LabelAnalysis } from '../../lib/nutrition'
import type { Food } from '../../lib/types'
import { CustomFoodSheet, type CustomFoodPrefill } from './CustomFoodSheet'

const KIND_LABEL: Record<string, string> = {
  whole_food: 'Whole food',
  minimally_processed: 'Minimally processed',
  added_sugar: 'Added sugar',
  sweetener: 'Sweetener',
  refined_grain: 'Refined grain',
  oil_or_fat: 'Oil / fat',
  salt: 'Salt',
  preservative: 'Preservative',
  emulsifier_or_thickener: 'Emulsifier / thickener',
  flavoring: 'Flavouring',
  coloring: 'Colouring',
  vitamin_or_mineral: 'Vitamin / mineral',
  other_additive: 'Additive',
}
const WHOLE = new Set(['whole_food', 'minimally_processed'])

const RATING: Record<LabelAnalysis['wholeFoodRating'], string> = {
  mostly_whole_foods: 'Mostly whole-food ingredients',
  some_processing: 'Some processed ingredients',
  highly_processed: 'Mostly processed ingredients',
  unknown: 'Could not tell',
}

/** Shows an ingredient analysis. Neutral wording: it informs, it doesn't judge. */
export function LabelResult({ a, onSave }: { a: LabelAnalysis; onSave?: () => void }) {
  if (!a.readable)
    return (
      <Card>
        <Note>{a.summary || 'No readable label found in that photo. Try again closer, with the ingredients in focus and good light.'}</Note>
      </Card>
    )
  const whole = a.ingredients.filter((i) => WHOLE.has(i.kind)).length
  const n = a.nutrition
  return (
    <div className="flex flex-col gap-4">
      <Card>
        <p className="text-xs font-bold uppercase tracking-wider text-accent">{RATING[a.wholeFoodRating]}</p>
        <h2 className="mt-1 font-display text-lg font-bold">{a.productName ?? 'This product'}</h2>
        <p className="mt-2 text-sm leading-relaxed">{a.summary}</p>
        {a.ingredients.length > 0 && (
          <p className="mt-3 text-xs text-text-2">
            {whole} of {a.ingredients.length} ingredients are whole or minimally processed foods.
          </p>
        )}
        {a.allergens.length > 0 && (
          <p className="mt-2 text-xs">
            <span className="font-semibold">Allergens:</span> <span className="text-text-2">{a.allergens.join(', ')}</span>
          </p>
        )}
      </Card>

      {a.ingredients.length > 0 && (
        <Card className="!p-0">
          <h3 className="border-b border-line px-4 py-2.5 font-display text-sm font-bold">Ingredients, in label order</h3>
          <ol className="divide-y divide-line">
            {a.ingredients.map((i, idx) => (
              <li key={idx} className="px-4 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold">{i.name}</span>
                  <span
                    className={cx(
                      'rounded px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider',
                      WHOLE.has(i.kind) ? 'bg-accent-soft text-accent' : 'border border-line text-text-2',
                    )}
                  >
                    {KIND_LABEL[i.kind] ?? i.kind}
                  </span>
                </div>
                <p className="mt-0.5 text-xs leading-relaxed text-text-2">{i.explanation}</p>
              </li>
            ))}
          </ol>
        </Card>
      )}

      {n && (
        <Card>
          <CardHeader title="Nutrition panel" meta={n.servingLabel ? `per ${n.servingLabel}` : 'per serving'} />
          <dl className="grid grid-cols-3 gap-2 text-center sm:grid-cols-5">
            {(
              [
                ['Calories', n.calories, ''],
                ['Protein', n.proteinG, 'g'],
                ['Carbs', n.carbsG, 'g'],
                ['Fat', n.fatG, 'g'],
                ['Fiber', n.fiberG, 'g'],
                ['Sugar', n.sugarG, 'g'],
                ['Added sugar', n.addedSugarG, 'g'],
                ['Sodium', n.sodiumMg, 'mg'],
              ] as const
            ).map(([l, v, u]) => (
              <div key={l} className="rounded-lg bg-bg-2 px-1 py-2">
                <dd className="font-display tabular text-base font-bold">{v == null ? '–' : `${v}${u}`}</dd>
                <dt className="text-[10px] text-text-2">{l}</dt>
              </div>
            ))}
          </dl>
          <p className="mt-3 text-xs text-text-2">Read from the photo; check it against the label before you rely on it.</p>
          {onSave && (
            <Button variant="primary" className="mt-3 w-full" onClick={onSave}>
              <Save /> Review &amp; save as a food
            </Button>
          )}
        </Card>
      )}
    </div>
  )
}

export function LabelScanPage() {
  const auth = useAuth()
  const camera = useRef<HTMLInputElement>(null)
  const library = useRef<HTMLInputElement>(null)
  const [preview, setPreview] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [result, setResult] = useState<LabelAnalysis | null>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<Food | null>(null)

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setResult(null)
    setSaved(null)
    setBusy(true)
    try {
      const img = await prepareImage(file)
      setPreview(img.preview)
      setResult(await analyzeLabel({ image: img.data, mediaType: 'image/jpeg' }))
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Something went wrong.')
    } finally {
      setBusy(false)
      if (camera.current) camera.current.value = ''
      if (library.current) library.current.value = ''
    }
  }

  const prefill: CustomFoodPrefill | undefined = result?.nutrition
    ? {
        name: result.productName ?? '',
        servingLabel: result.nutrition.servingLabel?.replace(/\s*\(.*\)\s*$/, '') ?? '',
        servingGrams: result.nutrition.servingGrams,
        perServing: {
          calories: result.nutrition.calories,
          proteinG: result.nutrition.proteinG,
          carbsG: result.nutrition.carbsG,
          fatG: result.nutrition.fatG,
          fiberG: result.nutrition.fiberG,
          sugarG: result.nutrition.sugarG,
          sodiumMg: result.nutrition.sodiumMg,
        },
        ingredients: result.ingredients.map((i) => i.name).join(', '),
      }
    : undefined

  const signedIn = Boolean(auth.session)

  return (
    <div className="mx-auto max-w-2xl">
      <PageHeader title="Label check" subtitle="Photograph an ingredient list or nutrition label and get each ingredient explained" />

      {!cloudConfigured || !signedIn ? (
        <Card>
          <div className="flex gap-3">
            <Info className="mt-0.5 size-5 shrink-0 text-accent" />
            <Note>
              Label check sends the photo to Claude through Ascend’s server, so it needs you to be signed in (Profile → Account). The photo
              is analysed and then discarded; it is never stored.
            </Note>
          </div>
        </Card>
      ) : (
        <Card>
          <div className="flex flex-col gap-3 sm:flex-row">
            <Button variant="primary" className="flex-1" disabled={busy} onClick={() => camera.current?.click()}>
              <Camera /> Take photo
            </Button>
            <Button className="flex-1" disabled={busy} onClick={() => library.current?.click()}>
              <ImageUp /> Choose photo
            </Button>
          </div>
          <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => onFile(e.target.files?.[0])} aria-label="Take a photo of a label" />
          <input ref={library} type="file" accept="image/*" hidden onChange={(e) => onFile(e.target.files?.[0])} aria-label="Choose a photo of a label" />
          <p className="mt-3 text-xs text-text-2">
            Tip: fill the frame with the ingredients and the Nutrition Facts panel, in good light. Photos are analysed then discarded.
          </p>
        </Card>
      )}

      {(preview || busy) && (
        <div className="mt-4 flex items-start gap-3">
          {preview && <img src={preview} alt="Your label photo" className="h-24 w-24 shrink-0 rounded-lg border border-line object-cover" />}
          {busy && (
            <p className="flex items-center gap-2 pt-2 text-sm text-text-2" role="status">
              <Loader2 className="size-4 animate-spin" /> Reading the label… this takes 5–20 seconds.
            </p>
          )}
          {!busy && result && (
            <Button size="sm" variant="ghost" onClick={() => camera.current?.click()}>
              <RotateCcw /> Scan another
            </Button>
          )}
        </div>
      )}

      {error && (
        <p role="alert" className="mt-4 rounded-lg border border-line px-3 py-2 text-sm">
          {error}
        </p>
      )}

      {result && (
        <div className="mt-4">
          {saved && (
            <p role="status" className="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-sm">
              Saved “{saved.name}” to your foods. Log it from Add food → My foods.
            </p>
          )}
          <LabelResult a={result} onSave={result.nutrition ? () => setSaving(true) : undefined} />
        </div>
      )}

      {!result && !busy && (
        <p className="mt-6 flex items-start gap-2 text-xs text-text-2">
          <Sparkles className="mt-0.5 size-3.5 shrink-0 text-accent" />
          Analysis by Claude. It explains what each ingredient is so you can decide for yourself; it isn’t medical or dietary advice.
        </p>
      )}

      <CustomFoodSheet open={saving} onClose={() => setSaving(false)} prefill={prefill} onSaved={setSaved} />
    </div>
  )
}
