/**
 * POST /api/analyze-label
 * Body: { image?: base64 JPEG/PNG/WebP (no data: prefix), mediaType?, ingredientsText?, productName? }
 *
 * Reads a food label (photo) or an ingredient list (text) with Claude and returns a
 * plain-language explanation of each ingredient plus the nutrition panel, as JSON.
 *
 * Server-only secrets (set in Vercel → Settings → Environment Variables):
 *   ANTHROPIC_API_KEY  – your Claude API key
 *   ALLOWED_EMAILS     – comma-separated emails allowed to use this (it costs money per call)
 * The caller must be signed in to Ascend (Supabase access token in Authorization).
 * Photos are processed in memory and never stored.
 */
import Anthropic from '@anthropic-ai/sdk'
import { zodOutputFormat } from '@anthropic-ai/sdk/helpers/zod'
import { z } from 'zod'

// Public project values (same as the app's VITE_ variables); can be overridden by env.
const SUPABASE_URL = process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || 'https://mlovjjgrqnsedjvglrcl.supabase.co'
const SUPABASE_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || 'sb_publishable_u65KFkPPc5V-tcYyoE3xqg_13XUAa3t'

const MODEL = 'claude-opus-5-5'
const MAX_IMAGE_BYTES = 3_500_000

const num = z.number().nullable()
export const LabelAnalysis = z.object({
  readable: z.boolean().describe('false if the image does not show a readable food label or ingredient list'),
  productName: z.string().nullable(),
  summary: z
    .string()
    .describe('2-4 plain sentences: what the product is mostly made of, in neutral, non-judgmental language'),
  wholeFoodRating: z
    .enum(['mostly_whole_foods', 'some_processing', 'highly_processed', 'unknown'])
    .describe('How close the ingredient list is to whole foods'),
  ingredients: z.array(
    z.object({
      name: z.string().describe('As written on the label'),
      kind: z.enum([
        'whole_food',
        'minimally_processed',
        'added_sugar',
        'sweetener',
        'refined_grain',
        'oil_or_fat',
        'salt',
        'preservative',
        'emulsifier_or_thickener',
        'flavoring',
        'coloring',
        'vitamin_or_mineral',
        'other_additive',
      ]),
      explanation: z.string().describe('One short sentence: what it is and why it is in the food'),
    }),
  ),
  allergens: z.array(z.string()).describe('Allergens declared or clearly present, e.g. milk, soy, wheat'),
  nutrition: z
    .object({
      servingLabel: z.string().nullable().describe('Serving size as printed, e.g. "2/3 cup (55g)"'),
      servingGrams: num.describe('Serving size in grams (or ml for drinks) if printed'),
      calories: num,
      proteinG: num,
      carbsG: num,
      fatG: num,
      fiberG: num,
      sugarG: num,
      addedSugarG: num,
      sodiumMg: num,
    })
    .nullable()
    .describe('Values per serving exactly as printed on the Nutrition Facts panel; null if no panel is visible'),
})
export type LabelAnalysis = z.infer<typeof LabelAnalysis>

const SYSTEM = `You help someone who aims to eat mostly whole foods understand packaged food labels.
Read the label carefully and explain each ingredient in plain, friendly language.
Rules:
- Be factual and neutral. Never shame, moralise, or call foods "good"/"bad", "clean"/"junk". No diet or medical advice.
- Classify each ingredient honestly; flag added sugars (including syrups, juice concentrates, dextrose, maltodextrin) and additives so the person can decide for themselves.
- Copy nutrition numbers exactly as printed; use null for anything not visible. Never guess or invent numbers.
- If the text is partly unreadable, only include what you can actually read and say so in the summary.`

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } })

async function authorise(request: Request): Promise<Response | null> {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return json({ error: 'Sign in to Ascend (Profile → Account) to use label scanning.' }, 401)
  let email: string | undefined
  try {
    const r = await fetch(`${SUPABASE_URL}/auth/v1/user`, {
      headers: { apikey: SUPABASE_KEY, authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(8000),
    })
    if (!r.ok) return json({ error: 'Your session expired. Sign in again.' }, 401)
    email = ((await r.json()) as { email?: string }).email?.toLowerCase()
  } catch {
    return json({ error: 'Could not verify your sign-in. Try again.' }, 502)
  }
  // Forgiving parsing: commas, semicolons or spaces between emails; quotes ignored.
  const allowed = (process.env.ALLOWED_EMAILS ?? '')
    .replace(/["'<>]/g, ' ')
    .split(/[\s,;]+/)
    .map((e) => e.trim().toLowerCase())
    .filter((e) => e.includes('@'))
  if (!allowed.length)
    return json(
      {
        error: process.env.ALLOWED_EMAILS?.trim()
          ? 'ALLOWED_EMAILS is set but has no full email address in it (it needs the whole address, e.g. name@gmail.com).'
          : 'Label scanning is not set up yet: ALLOWED_EMAILS is missing on the server.',
      },
      503,
    )
  if (!email || !allowed.includes(email))
    return json(
      {
        error: email
          ? `You're signed in as ${email}, which isn't in ALLOWED_EMAILS. Put exactly that address in Vercel and redeploy.`
          : 'This account has no email address, so it cannot be allowed for label scanning.',
      },
      403,
    )
  return null
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY)
    return json({ error: 'Label scanning is not set up yet: ANTHROPIC_API_KEY is missing on the server.' }, 503)
  const denied = await authorise(request)
  if (denied) return denied

  let body: { image?: string; mediaType?: string; ingredientsText?: string; productName?: string }
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid request.' }, 400)
  }
  const mediaType = (['image/jpeg', 'image/png', 'image/webp'] as const).find((m) => m === body.mediaType) ?? 'image/jpeg'
  const content: Anthropic.Beta.BetaContentBlockParam[] = []
  if (body.image) {
    if (body.image.length * 0.75 > MAX_IMAGE_BYTES) return json({ error: 'That photo is too large.' }, 413)
    content.push({ type: 'image', source: { type: 'base64', media_type: mediaType, data: body.image } })
    content.push({ type: 'text', text: 'Here is a photo of a food label. Explain the ingredients and read the nutrition panel.' })
  } else if (body.ingredientsText?.trim()) {
    content.push({
      type: 'text',
      text: `Product: ${body.productName?.slice(0, 200) || 'unknown'}\nIngredient list:\n${body.ingredientsText.slice(0, 6000)}\n\nExplain these ingredients. There is no nutrition panel, so set nutrition to null.`,
    })
  } else {
    return json({ error: 'Send a photo or an ingredient list.' }, 400)
  }

  // Tolerate copy/paste artefacts: surrounding quotes, spaces or line breaks.
  const apiKey = process.env.ANTHROPIC_API_KEY.trim().replace(/^["']+|["']+$/g, '').trim()
  if (!apiKey.startsWith('sk-ant-'))
    return json(
      {
        error:
          'ANTHROPIC_API_KEY in Vercel doesn’t look like a Claude API key (they start with “sk-ant-”). Create one at console.anthropic.com → API Keys and paste the whole key.',
      },
      503,
    )
  const client = new Anthropic({ apiKey })
  const format = zodOutputFormat(LabelAnalysis)
  try {
    const response = await client.beta.messages.create({
      model: MODEL,
      max_tokens: 8000,
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      system: SYSTEM,
      output_config: { effort: 'low', format: { type: 'json_schema', schema: format.schema } },
      messages: [{ role: 'user', content }],
    })
    if (response.stop_reason === 'refusal')
      return json({ error: 'Claude could not analyse this image. Try a clearer photo of the label.' }, 422)
    if (response.stop_reason === 'max_tokens') return json({ error: 'The label was too long to analyse in one go.' }, 422)
    const text = response.content.flatMap((b) => (b.type === 'text' ? [b.text] : [])).join('')
    const parsed = LabelAnalysis.safeParse(JSON.parse(text))
    if (!parsed.success) return json({ error: 'The analysis came back in an unexpected format. Try again.' }, 502)
    return json({ analysis: parsed.data })
  } catch (err) {
    if (err instanceof Anthropic.RateLimitError) return json({ error: 'Too many requests right now. Try again in a minute.' }, 429)
    if (err instanceof Anthropic.AuthenticationError)
      return json(
        {
          error:
            'Claude rejected the API key. Make sure ANTHROPIC_API_KEY holds the full key (copied when it was created) and that the key has not been deleted in console.anthropic.com.',
        },
        503,
      )
    if (err instanceof Anthropic.PermissionDeniedError)
      return json({ error: 'This Claude API key is not allowed to use this model. Check the key’s workspace in console.anthropic.com.' }, 503)
    if (err instanceof Anthropic.BadRequestError && /credit balance/i.test(err.message))
      return json({ error: 'Your Claude API account has no credit. Add credit at console.anthropic.com → Billing.' }, 503)
    if (err instanceof Anthropic.APIError) return json({ error: `Claude API error (${err.status ?? 'network'}). Try again.` }, 502)
    return json({ error: 'Something went wrong analysing the label.' }, 500)
  }
}
