import { format, subDays } from 'date-fns'
import { db } from './db'
import { dayKey, parseDay } from './dates'
import { doneDatesByHabit, habitStats, milestonesFor } from './progress'
import { isDone, kgToDisplay, kmToDisplay, volumeKg } from './training'
import type { Settings } from './types'
import { mlToDisplay } from './units'

/**
 * A compact, plain-text snapshot of what the user has actually logged, for the coach.
 * Only summaries are sent (no photos, no raw history), and nothing is invented: anything
 * not logged is simply left out.
 */
export async function buildCoachContext(settings: Settings): Promise<string> {
  const today = dayKey()
  const d = (n: number) => dayKey(subDays(new Date(), n))
  const from28 = d(27)
  const last7 = (x: string) => x >= d(6) && x <= today
  const prev7 = (x: string) => x >= d(13) && x <= d(7)
  const u = settings.units
  const g = settings.goals

  const [workouts, routines, food, water, habits, logs, checkins, health, sleep, body] = await Promise.all([
    db.workouts.where('date').aboveOrEqual(from28).toArray(),
    db.routines.toArray(),
    db.food.where('date').aboveOrEqual(d(13)).toArray(),
    db.water.where('date').aboveOrEqual(d(13)).toArray(),
    db.habits.toArray(),
    db.habitLogs.toArray(),
    db.checkins.where('date').aboveOrEqual(d(13)).toArray(),
    db.healthDaily.where('date').aboveOrEqual(d(13)).toArray(),
    db.sleep.where('date').aboveOrEqual(d(13)).toArray(),
    db.body.orderBy('date').toArray(),
  ])

  const L: string[] = []
  const now = new Date()
  L.push(`Today: ${format(now, 'EEEE, MMMM d, yyyy')} (local time ${format(now, 'HH:mm')}).${settings.name ? ` Name: ${settings.name}.` : ''}`)
  const goals = [
    `${g.workoutsPerWeek} workouts/week`,
    `water ${mlToDisplay(g.waterMl, u.volume)} ${u.volume}/day`,
    g.calories ? `${g.calories} kcal/day` : null,
    g.proteinG ? `protein ${g.proteinG} g/day` : null,
    g.steps ? `${g.steps.toLocaleString()} steps/day` : null,
  ].filter(Boolean)
  L.push(`Goals they set: ${goals.join(', ')}. Units: ${u.weight}, ${u.distance}, ${u.volume}.`)

  // ---- Training
  const done = workouts.filter(isDone)
  const name = (w: (typeof done)[number]) => (w.kind === 'cardio' ? `${w.activity ?? 'Cardio'}${w.distanceKm ? ` ${Math.round(kmToDisplay(w.distanceKm, u.distance) * 10) / 10} ${u.distance}` : ''}${w.durationMin ? ` ${Math.round(w.durationMin)} min` : ''}` : w.name)
  const list = (ws: typeof done) => ws.sort((a, b) => a.date.localeCompare(b.date)).map((w) => `${format(parseDay(w.date), 'EEE MMM d')}: ${name(w)}`).join('; ')
  const w7 = done.filter((w) => last7(w.date))
  const wPrev = done.filter((w) => prev7(w.date))
  L.push('')
  L.push(`TRAINING (last 28 days: ${done.length} sessions)`)
  L.push(`- Last 7 days: ${w7.length} session(s)${w7.length ? ` — ${list(w7)}` : ''}.`)
  L.push(`- The 7 days before: ${wPrev.length} session(s).`)
  const planned = routines.filter((r) => !r.archived && r.days.includes(now.getDay()))
  if (planned.length) L.push(`- Planned for today: ${planned.map((r) => r.name).join(', ')}.`)
  const todayDone = done.filter((w) => w.date === today)
  L.push(`- Trained today: ${todayDone.length ? `yes (${todayDone.map(name).join(', ')})` : 'not yet'}.`)
  // Strength: per-routine volume trend (same workout name, last vs first in 28 days).
  const byName = new Map<string, { date: string; v: number }[]>()
  for (const w of done) {
    if (w.kind !== 'strength') continue
    const v = (w.exercises ?? []).reduce((s, e) => s + volumeKg(e), 0)
    if (v > 0) (byName.get(w.name) ?? byName.set(w.name, []).get(w.name)!).push({ date: w.date, v })
  }
  for (const [n, xs] of byName) {
    if (xs.length < 2) continue
    xs.sort((a, b) => a.date.localeCompare(b.date))
    const pct = Math.round(((xs[xs.length - 1].v - xs[0].v) / xs[0].v) * 100)
    L.push(`- "${n}" total volume: ${kgToDisplay(xs[0].v, u.weight).toLocaleString()} → ${kgToDisplay(xs[xs.length - 1].v, u.weight).toLocaleString()} ${u.weight} (${pct >= 0 ? '+' : ''}${pct}%) over ${xs.length} sessions.`)
  }

  // ---- Nutrition
  const kcal = new Map<string, { k: number; p: number }>()
  for (const f of food) {
    const c = kcal.get(f.date) ?? { k: 0, p: 0 }
    kcal.set(f.date, { k: c.k + f.calories, p: c.p + f.proteinG })
  }
  const summarise = (pred: (x: string) => boolean) => {
    const days = [...kcal.entries()].filter(([x]) => pred(x) && x !== today)
    if (!days.length) return 'nothing logged'
    const k = Math.round(days.reduce((s, [, v]) => s + v.k, 0) / days.length)
    const p = Math.round(days.reduce((s, [, v]) => s + v.p, 0) / days.length)
    const nearCal = g.calories ? days.filter(([, v]) => Math.abs(v.k - g.calories!) <= g.calories! * 0.1).length : null
    const hitP = g.proteinG ? days.filter(([, v]) => v.p >= g.proteinG! * 0.9).length : null
    return `logged ${days.length} day(s), avg ${k} kcal & ${p} g protein on logged days${nearCal != null ? `, within 10% of calorie target on ${nearCal}` : ''}${hitP != null ? `, protein target met on ${hitP}` : ''}`
  }
  L.push('')
  L.push('NUTRITION')
  L.push(`- Last 7 days (excluding today): ${summarise(last7)}.`)
  L.push(`- The 7 days before: ${summarise(prev7)}.`)
  const t = kcal.get(today)
  L.push(`- Today so far: ${t ? `${Math.round(t.k)} kcal, ${Math.round(t.p)} g protein logged` : 'nothing logged yet'}.`)

  // ---- Water
  const ml = new Map<string, number>()
  for (const w of water) ml.set(w.date, (ml.get(w.date) ?? 0) + w.ml)
  const met = (pred: (x: string) => boolean) => [...ml.entries()].filter(([x, v]) => pred(x) && x !== today && v >= g.waterMl).length
  L.push('')
  L.push(`WATER: goal met on ${met(last7)} of the last 7 days (before today), ${met(prev7)} the week before. Today so far: ${mlToDisplay(ml.get(today) ?? 0, u.volume)} ${u.volume}.`)

  // ---- Habits
  const active = habits.filter((h) => !h.archived)
  if (active.length) {
    const dates = doneDatesByHabit(logs)
    L.push('')
    L.push('HABITS')
    for (const h of active) {
      const ds = dates.get(h.id) ?? []
      const s = habitStats(ds, h.createdAt, today)
      L.push(`- "${h.name}": ${Math.round(s.rate30 * 100)}% of the last ${s.window} day(s), current streak ${s.current}, best ${s.best}, done today: ${ds.includes(today) ? 'yes' : 'not yet'}.`)
      const recent = milestonesFor(h.id, ds).filter((m) => m.date >= d(6))
      for (const m of recent) L.push(`  Milestone ${format(parseDay(m.date), 'MMM d')}: ${m.kind === 'streak' ? `${m.n} days in a row` : `${m.n} total check-offs`}.`)
    }
  }

  // ---- Check-ins
  if (checkins.length) {
    L.push('')
    L.push('DAILY CHECK-INS (1 = low, 5 = high)')
    for (const c of checkins.sort((a, b) => a.date.localeCompare(b.date)))
      L.push(`- ${format(parseDay(c.date), 'EEE MMM d')}: mood ${c.mood}, energy ${c.energy}${c.stress ? `, stress ${c.stress}` : ''}${c.focus ? `, focus "${c.focus}"` : ''}${c.note ? `, note "${c.note.slice(0, 200)}"` : ''}.`)
  }

  // ---- Apple Health (from their Shortcut)
  const avg = (m: string, pred: (x: string) => boolean) => {
    const xs = health.filter((h) => h.metric === m && pred(h.date) && h.date !== today)
    return xs.length ? { v: xs.reduce((s, h) => s + h.value, 0) / xs.length, n: xs.length } : null
  }
  const hl: string[] = []
  const steps = avg('steps', last7)
  if (steps) hl.push(`steps avg ${Math.round(steps.v).toLocaleString()}/day over ${steps.n} day(s)`)
  const kc = avg('active_kcal', last7)
  if (kc) hl.push(`active energy avg ${Math.round(kc.v)} kcal`)
  const ex = avg('exercise_min', last7)
  if (ex) hl.push(`exercise avg ${Math.round(ex.v)} min`)
  const rhr = avg('resting_hr', last7)
  if (rhr) hl.push(`resting HR avg ${Math.round(rhr.v)} bpm`)
  if (hl.length) {
    L.push('')
    L.push(`APPLE HEALTH, last 7 days (daily totals sent by their Shortcut, not workouts): ${hl.join(', ')}.`)
  }

  // ---- Optional extras, only if they log them
  const sl = sleep.filter((s) => last7(s.date))
  if (sl.length) L.push(`SLEEP check-ins last 7 days: avg ${Math.round((sl.reduce((s, x) => s + x.hours, 0) / sl.length) * 10) / 10} h over ${sl.length} night(s).`)
  const weights = body.filter((b) => b.weightKg != null)
  if (weights.length) {
    const last = weights[weights.length - 1]
    const base = weights.find((b) => b.date >= d(30) && b.id !== last.id)
    L.push(
      `BODY (optional; don't make this the focus unless they ask): latest weight ${kgToDisplay(last.weightKg!, u.weight)} ${u.weight} on ${format(parseDay(last.date), 'MMM d')}${base ? `, ${kgToDisplay(base.weightKg!, u.weight)} ${u.weight} on ${format(parseDay(base.date), 'MMM d')}` : ''}.`,
    )
  }
  return L.join('\n')
}
