import { addDays, addMonths, addWeeks, differenceInCalendarDays, endOfMonth, format, startOfMonth, startOfWeek } from 'date-fns'
import { db } from './db'
import { dayKey, parseDay } from './dates'
import { mergeSleep } from './progress'
import { isDone, prsIn, strengthHistory, volumeKg, type PR } from './training'
import type { Settings } from './types'

/**
 * Weekly / monthly reports. Every number comes from the user's own records for that period;
 * nothing is estimated or filled in. Missing data stays missing (null) and is hidden in the UI.
 */

export type ReportKind = 'week' | 'month'

export interface Period {
  kind: ReportKind
  start: string
  end: string
  label: string
  /** Calendar days in the period. */
  days: number
  /** Days of the period that have happened (including today). */
  elapsed: number
}

export function periodOf(kind: ReportKind, d: Date = new Date(), today: Date = new Date()): Period {
  const s = kind === 'week' ? startOfWeek(d, { weekStartsOn: 1 }) : startOfMonth(d)
  const e = kind === 'week' ? addDays(s, 6) : endOfMonth(s)
  const days = differenceInCalendarDays(e, s) + 1
  const elapsed = Math.max(0, Math.min(days, differenceInCalendarDays(today, s) + 1))
  const label =
    kind === 'month'
      ? format(s, 'MMMM yyyy')
      : s.getMonth() === e.getMonth()
        ? `${format(s, 'MMM d')} – ${format(e, 'd, yyyy')}`
        : `${format(s, s.getFullYear() === e.getFullYear() ? 'MMM d' : 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`
  return { kind, start: dayKey(s), end: dayKey(e), label, days, elapsed }
}

export const shiftPeriod = (p: Period, n: number, today: Date = new Date()) =>
  periodOf(p.kind, p.kind === 'week' ? addWeeks(parseDay(p.start), n) : addMonths(parseDay(p.start), n), today)

const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null)

export interface ReportPR extends PR {
  date: string
}

export interface Summary {
  workouts: number
  strength: number
  cardio: number
  minutes: number
  volumeKg: number
  distanceKm: number
  prs: ReportPR[]
  foodDays: number
  avgCalories: number | null
  avgProteinG: number | null
  waterDays: number
  waterAvgMl: number | null
  waterGoalDays: number
  sleepNights: number
  sleepAvg: number | null
  sleepGoalNights: number
  stepsAvg: number | null
  activeKcalAvg: number | null
  exerciseMinAvg: number | null
  restingHrAvg: number | null
  habitsDone: number
  habitsPossible: number
  weightStartKg: number | null
  weightEndKg: number | null
  bodyFatStart: number | null
  bodyFatEnd: number | null
  checkins: number
  moodAvg: number | null
  energyAvg: number | null
  photos: number
}

export async function summarize(p: Period, s: Settings): Promise<Summary> {
  const { start, end } = p
  const [workoutsAll, food, water, sleep, health, habits, habitLogs, body, checkins, photos, history] = await Promise.all([
    db.workouts.where('date').between(start, end, true, true).toArray(),
    db.food.where('date').between(start, end, true, true).toArray(),
    db.water.where('date').between(start, end, true, true).toArray(),
    db.sleep.where('date').between(start, end, true, true).toArray(),
    db.healthDaily.where('date').between(start, end, true, true).toArray(),
    db.habits.toArray(),
    db.habitLogs.where('date').between(start, end, true, true).toArray(),
    db.body.where('date').between(start, end, true, true).toArray(),
    db.checkins.where('date').between(start, end, true, true).toArray(),
    db.photos.where('date').between(start, end, true, true).toArray(),
    strengthHistory(),
  ])

  const workouts = workoutsAll.filter(isDone)
  const strength = workouts.filter((w) => w.kind === 'strength')
  const cardio = workouts.filter((w) => w.kind === 'cardio')
  const prs: ReportPR[] = strength.flatMap((w) => prsIn(w, history).map((pr) => ({ ...pr, date: w.date })))

  // Nutrition: averages over the days that have food logged (unlogged days aren't zero-calorie days).
  const foodByDay = new Map<string, { cal: number; protein: number }>()
  for (const f of food) {
    const d = foodByDay.get(f.date) ?? { cal: 0, protein: 0 }
    d.cal += f.calories
    d.protein += f.proteinG
    foodByDay.set(f.date, d)
  }

  const waterByDay = new Map<string, number>()
  for (const w of water) waterByDay.set(w.date, (waterByDay.get(w.date) ?? 0) + w.ml)

  const metric = (m: string) => health.filter((h) => h.metric === m).map((h) => h.value)
  const nights = mergeSleep(sleep, health.filter((h) => h.metric === 'sleep_hours'))

  // Habits: possible = each active habit × each elapsed day since it was created.
  const lastDay = dayKey(addDays(parseDay(start), Math.max(0, p.elapsed - 1)))
  const active = habits.filter((h) => !h.archived)
  const activeIds = new Set(active.map((h) => h.id))
  let habitsPossible = 0
  if (p.elapsed > 0)
    for (const h of active) {
      const from = dayKey(new Date(h.createdAt)) > start ? dayKey(new Date(h.createdAt)) : start
      if (from <= lastDay) habitsPossible += differenceInCalendarDays(parseDay(lastDay), parseDay(from)) + 1
    }
  const habitsDone = new Set(habitLogs.filter((l) => l.done && activeIds.has(l.habitId) && l.date <= lastDay).map((l) => `${l.habitId}|${l.date}`)).size

  const bodySorted = [...body].sort((a, b) => a.date.localeCompare(b.date))
  const firstLast = (k: 'weightKg' | 'bodyFatPct') => {
    const xs = bodySorted.filter((b) => b[k] != null)
    return xs.length ? [xs[0][k]!, xs[xs.length - 1][k]!] : [null, null]
  }
  const [weightStartKg, weightEndKg] = firstLast('weightKg')
  const [bodyFatStart, bodyFatEnd] = firstLast('bodyFatPct')

  return {
    workouts: workouts.length,
    strength: strength.length,
    cardio: cardio.length,
    minutes: workouts.reduce((a, w) => a + (w.durationMin ?? 0), 0),
    volumeKg: strength.reduce((a, w) => a + (w.exercises ?? []).reduce((b, we) => b + volumeKg(we), 0), 0),
    distanceKm: cardio.reduce((a, w) => a + (w.distanceKm ?? 0), 0),
    prs,
    foodDays: foodByDay.size,
    avgCalories: avg([...foodByDay.values()].map((d) => d.cal)),
    avgProteinG: avg([...foodByDay.values()].map((d) => d.protein)),
    waterDays: waterByDay.size,
    waterAvgMl: avg([...waterByDay.values()]),
    waterGoalDays: [...waterByDay.values()].filter((ml) => ml >= s.goals.waterMl).length,
    sleepNights: nights.length,
    sleepAvg: avg(nights.map((n) => n.hours)),
    sleepGoalNights: nights.filter((n) => n.hours >= s.goals.sleepHours).length,
    stepsAvg: avg(metric('steps')),
    activeKcalAvg: avg(metric('active_kcal')),
    exerciseMinAvg: avg(metric('exercise_min')),
    restingHrAvg: avg(metric('resting_hr')),
    habitsDone,
    habitsPossible,
    weightStartKg,
    weightEndKg,
    bodyFatStart,
    bodyFatEnd,
    checkins: checkins.length,
    moodAvg: avg(checkins.map((c) => c.mood)),
    energyAvg: avg(checkins.map((c) => c.energy)),
    photos: photos.length,
  }
}

export const isEmpty = (r: Summary) =>
  !r.workouts && !r.foodDays && !r.waterDays && !r.sleepNights && r.stepsAvg == null && r.activeKcalAvg == null &&
  !r.habitsDone && r.weightEndKg == null && r.bodyFatEnd == null && !r.checkins && !r.photos

/**
 * Short positive highlights. Only things that went well are called out; a quieter period
 * simply has fewer highlights. Nothing here judges weight or food choices.
 */
export function highlights(p: Period, cur: Summary, prev: Summary, s: Settings): string[] {
  const out: string[] = []
  const unit = p.kind
  const goal = s.goals.workoutsPerWeek
  if (unit === 'week' && goal > 0 && cur.workouts >= goal) out.push(`Workout goal reached: ${cur.workouts} of ${goal}.`)
  else if (cur.workouts > 0 && cur.workouts > prev.workouts && prev.workouts > 0)
    out.push(`${cur.workouts} workouts, up from ${prev.workouts} last ${unit}.`)
  else if (cur.workouts > 0) out.push(`${cur.workouts} workout${cur.workouts === 1 ? '' : 's'} completed.`)
  if (cur.prs.length) out.push(`${cur.prs.length} new personal record${cur.prs.length === 1 ? '' : 's'}.`)
  if (cur.waterGoalDays) out.push(`Water goal met on ${cur.waterGoalDays} day${cur.waterGoalDays === 1 ? '' : 's'}.`)
  if (cur.sleepGoalNights) out.push(`${cur.sleepGoalNights} night${cur.sleepGoalNights === 1 ? '' : 's'} with ${s.goals.sleepHours}h+ sleep.`)
  if (cur.habitsPossible && cur.habitsDone / cur.habitsPossible >= 0.7)
    out.push(`Habits done ${Math.round((cur.habitsDone / cur.habitsPossible) * 100)}% of the time.`)
  if (cur.foodDays >= Math.min(5, p.elapsed) && cur.foodDays > 0) out.push(`Food logged on ${cur.foodDays} day${cur.foodDays === 1 ? '' : 's'}.`)
  if (cur.checkins >= 3) out.push(`Checked in ${cur.checkins} times.`)
  return out
}
