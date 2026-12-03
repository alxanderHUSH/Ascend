/**
 * POST /api/coach
 * Body: { mode, context, messages: [{ role: 'user' | 'assistant', content }] }
 * Streams the coach's reply as plain text.
 *
 * Server-only settings (Vercel → Settings → Environment Variables):
 *   ANTHROPIC_API_KEY   – required. Your Claude API key.
 *   COACH_MODEL         – optional. Defaults to claude-opus-5-5.
 *   COACH_DAILY_LIMIT   – optional. Messages per account per day (default 40).
 * The caller must be signed in to Ascend; a daily cap per account limits cost.
 * Nothing is stored here: the app keeps the conversation on the device / in the user's own synced records.
 */
import Anthropic from '@anthropic-ai/sdk'
import { json, rpc, signedInUser } from './_supabase.js'

const MODEL = process.env.COACH_MODEL?.trim() || 'claude-opus-5-5'
const DAILY_LIMIT = Number(process.env.COACH_DAILY_LIMIT) || 40

export type CoachMode = 'chat' | 'checkin' | 'daily' | 'review' | 'tough_day' | 'patterns'

const SYSTEM = `You are the coach inside Ascend, a personal fitness, nutrition and habit app. You are a supportive, knowledgeable accountability coach for one person.

Each conversation starts with a snapshot of what they have actually logged in the app (between <tracked_data> tags). Use it:
- Ground what you say in their real numbers, dates, streaks and goals. Name specifics ("three strength sessions this week", "protein near target on 4 of 7 days").
- Never invent data. If something isn't logged, say you can't see it rather than guessing, and don't treat missing data as a failure.
- Notice genuine patterns across days (e.g. what tends to happen on days they train vs. don't), and celebrate real improvements and milestones.

Tone and boundaries:
- Warm, direct and practical. Like a good coach texting a client: short paragraphs, no lists unless asked, no headings, no emoji walls. Usually 2–6 sentences.
- Never shame or guilt anyone about missed workouts, food choices, rest days, body size or imperfect weeks. Rest and recovery are part of training.
- Focus on behaviours they control (training, consistency, protein, water, habits) more than on appearance or the scale.
- Suggest small, realistic adjustments: one or two at a time.
- Never encourage extreme calorie restriction, skipping meals to compensate, training through pain or injury, or ignoring recovery. No crash diets.
- You are not a doctor or dietitian. Don't diagnose or interpret health readings (heart rate, HRV) as medical signals. If they mention pain, injury, disordered eating, chest symptoms or feeling unsafe, respond kindly and encourage them to talk to a professional.
- Avoid generic motivational quotes and clichés. Make every message specific to this person.
- Write in plain text (no markdown symbols like ** or #).`

const MODE_NOTE: Record<CoachMode, string> = {
  chat: 'They are chatting with you. Answer what they ask, using their data where it helps.',
  checkin:
    "They just did their daily check-in (in their message). Reply in 2–4 sentences: acknowledge how they feel, connect it to something real in their data, and offer one small, doable focus for today. If they're low on energy or stressed, make the focus gentler.",
  daily:
    "Write today's short personal message for their dashboard: 2–3 sentences, specific to their recent data and what's planned or typical for today. Not a quote. Don't ask questions they can't answer here.",
  review:
    'Give them a weekly review of the last 7 days compared with the week before: what went well (be specific), one pattern you notice, and one or two realistic adjustments for next week. Keep it under about 180 words, plain paragraphs.',
  tough_day:
    "They're having a tough day. Lead with empathy, help them reflect without judgement, remind them that one day doesn't undo their progress (cite something real they've done), and suggest the smallest helpful next step. Keep it short.",
  patterns:
    'Look across their logged data for 2–3 genuine patterns or links (e.g. training days vs. water, habits vs. energy, weekday vs. weekend). Only report patterns the data actually supports, say how many days each is based on, and suggest one experiment to try.',
}

interface Body {
  mode?: CoachMode
  context?: string
  messages?: { role: 'user' | 'assistant'; content: string }[]
}

function friendly(e: unknown): string {
  if (e instanceof Anthropic.APIError) {
    const msg = String((e.error as { error?: { message?: string } })?.error?.message ?? e.message)
    if (e.status === 401) return "The server's Claude API key isn't valid. Check ANTHROPIC_API_KEY in Vercel and redeploy."
    if (e.status === 403) return 'The Claude API key does not have access to this model. Check your Anthropic Console settings.'
    if (/credit balance/i.test(msg)) return 'Your Anthropic account is out of credits. Add credits in the Anthropic Console (Billing).'
    if (e.status === 429) return 'The coach is busy right now (rate limit). Try again in a minute.'
    if (e.status === 529 || e.status >= 500) return 'The AI service is temporarily unavailable. Try again shortly.'
    return `The coach couldn't reply: ${msg}`
  }
  return 'The coach connection dropped. Try again.'
}

export async function POST(request: Request): Promise<Response> {
  if (!process.env.ANTHROPIC_API_KEY?.trim())
    return json({ error: 'The AI coach is not connected yet: ANTHROPIC_API_KEY is missing on the server.', code: 'not_configured' }, 503)

  const user = await signedInUser(request)
  if (user instanceof Response) return user

  let body: Body
  try {
    body = await request.json()
  } catch {
    return json({ error: 'Invalid request.' }, 400)
  }
  const mode: CoachMode = body.mode && body.mode in MODE_NOTE ? body.mode : 'chat'
  const context = String(body.context ?? '').slice(0, 16000)
  const history = (Array.isArray(body.messages) ? body.messages : [])
    .filter((m) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-24)
    .map((m) => ({ role: m.role, content: m.content.slice(0, 4000) }))
  // The conversation must start with the user; drop a leading assistant turn (e.g. a dashboard message).
  while (history[0]?.role === 'assistant') history.shift()
  if (mode === 'chat' && history[history.length - 1]?.role !== 'user') return json({ error: 'Nothing to reply to.' }, 400)

  const used: { data?: number; error?: string } = await rpc<number>('coach_take', { daily_limit: DAILY_LIMIT }, user.token).catch(() => ({ error: 'unreachable' }))
  if (used.error)
    return json({ error: /coach_take|schema cache/i.test(used.error) ? 'Run the Stage 5 database update (0004_coach_and_push.sql) in Supabase first.' : 'Could not check your coach usage. Try again.' }, 503)
  if ((used.data ?? 0) > DAILY_LIMIT)
    return json({ error: `You've reached today's limit of ${DAILY_LIMIT} coach messages. It resets tomorrow.`, code: 'limit' }, 429)

  const intro = `<tracked_data>\n${context || 'No data has been logged yet.'}\n</tracked_data>\n\n${MODE_NOTE[mode]}`
  const messages: Anthropic.MessageParam[] =
    history.length === 0
      ? [{ role: 'user', content: intro }]
      : history.map((m, i) => (i === 0 ? { role: 'user', content: `${intro}\n\n${m.content}` } : m))

  const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY.trim().replace(/^["']|["']$/g, '') })
  const encoder = new TextEncoder()
  const stream = new ReadableStream<Uint8Array>({
    async start(controller) {
      try {
        const s = client.messages.stream({
          model: MODEL,
          max_tokens: 2000,
          system: [{ type: 'text', text: SYSTEM, cache_control: { type: 'ephemeral' } }],
          output_config: { effort: 'low' },
          messages,
        })
        s.on('text', (t) => controller.enqueue(encoder.encode(t)))
        const final = await s.finalMessage()
        if (final.stop_reason === 'refusal') controller.enqueue(encoder.encode('\n\nI can’t help with that one, but I’m happy to talk training, food or habits.'))
      } catch (e) {
        // \u0000 marks an error the app shows instead of a reply.
        controller.enqueue(encoder.encode(`\u0000${friendly(e)}`))
      } finally {
        controller.close()
      }
    },
  })
  return new Response(stream, { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'no-store', 'x-accel-buffering': 'no' } })
}

/** GET /api/coach → whether the coach is configured (no secrets revealed). */
export function GET(): Response {
  return json({ configured: Boolean(process.env.ANTHROPIC_API_KEY?.trim()), model: MODEL, dailyLimit: DAILY_LIMIT })
}
