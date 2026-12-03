import { addDays, addMonths, differenceInCalendarDays, format, startOfMonth, startOfWeek } from 'date-fns'
import { dayKey, parseDay, rangeStart, type RangeKey } from './dates'
import type { BodyEntry, HabitLog, MeasurementKey, SleepLog, WeightUnit } from './types'

/* ---------------- Time buckets for trend charts ---------------- */

export type Grain = 'day' | 'week' | 'month'

/** Short ranges plot each day; medium ranges by week; long ranges by month. */
export const grainFor = (r: RangeKey): Grain => (r === '7d' || r === '30d' ? 'day' : r === '90d' || r === '6m' ? 'week' : 'month')

export function bucketOf(date: string, g: Grain): string {
  if (g === 'day') return date
  const d = parseDay(date)
  return dayKey(g === 'week' ? startOfWeek(d, { weekStartsOn: 1 }) : startOfMonth(d))
}

/** Every bucket key from `from` to today (inclusive), oldest first. */
export function bucketsFrom(from: string, g: Grain, to: string = dayKey()): string[] {
  const out: string[] = []
  let cur = parseDay(bucketOf(from, g))
  const end = parseDay(to)
  while (cur <= end && out.length < 2000) {
    out.push(dayKey(cur))
    cur = g === 'day' ? addDays(cur, 1) : g === 'week' ? addDays(cur, 7) : addMonths(cur, 1)
  }
  return out
}

export const bucketLabel = (key: string, g: Grain) =>
  g === 'day' ? format(parseDay(key), 'MMM d') : g === 'week' ? `Week of ${format(parseDay(key), 'MMM d')}` : format(parseDay(key), 'MMMM yyyy')

export const bucketTick = (key: string, g: Grain) => format(parseDay(key), g === 'month' ? 'MMM yy' : g === 'week' ? 'MMM d' : 'EEE d')

/** Start of a range; for "All" the earliest date that has data (or today). */
export function startFor(range: RangeKey, earliest: string | null | undefined): string {
  if (range !== 'all') return rangeStart(range)
  return earliest && earliest < dayKey() ? earliest : dayKey()
}

/** Number of calendar days from `from` to today, inclusive. */
export const daysSince = (from: string) => differenceInCalendarDays(new Date(), parseDay(from)) + 1

/* ---------------- Body units ---------------- */

export const CM_PER_IN = 2.54
export const lengthUnit = (w: WeightUnit) => (w === 'lb' ? 'in' : 'cm')
export const cmToDisplay = (cm: number, w: WeightUnit) => Math.round((w === 'lb' ? cm / CM_PER_IN : cm) * 10) / 10
export const displayToCm = (v: number, w: WeightUnit) => (w === 'lb' ? v * CM_PER_IN : v)

export const MEASUREMENTS: { key: MeasurementKey; label: string }[] = [
  { key: 'waist', label: 'Waist' },
  { key: 'chest', label: 'Chest' },
  { key: 'hips', label: 'Hips' },
  { key: 'arm', label: 'Arm' },
  { key: 'thigh', label: 'Thigh' },
  { key: 'calf', label: 'Calf' },
  { key: 'neck', label: 'Neck' },
]

export const bodyId = (date: string) => `body_${date}`

export const hasAnyBodyValue = (b: Pick<BodyEntry, 'weightKg' | 'bodyFatPct' | 'muscleKg' | 'measurementsCm'>) =>
  b.weightKg != null || b.bodyFatPct != null || b.muscleKg != null || Object.values(b.measurementsCm).some((v) => v != null)

/* ---------------- Sleep: manual check-in first, Apple Health as fallback ---------------- */

export interface NightSleep {
  date: string
  hours: number
  source: 'manual' | 'apple_health'
  log?: SleepLog
}

/** One value per night. A manual check-in wins over the Apple Health total for the same morning. */
export function mergeSleep(logs: SleepLog[], apple: { date: string; value: number }[]): NightSleep[] {
  const map = new Map<string, NightSleep>()
  for (const a of apple) map.set(a.date, { date: a.date, hours: a.value, source: 'apple_health' })
  for (const l of logs) map.set(l.date, { date: l.date, hours: l.hours, source: l.source, log: l })
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date))
}

/* ---------------- Habit streaks and milestones ---------------- */

export interface HabitStats {
  current: number
  best: number
  total: number
  /** Completion rate over the last 30 days, or since the habit was created if newer. */
  rate30: number
  window: number
}

/** `doneDates` must be sorted ascending and unique. */
export function habitStats(doneDates: string[], createdAt: number, today: string = dayKey()): HabitStats {
  const set = new Set(doneDates)
  // Current streak: today doesn't count against you until it's over.
  let current = 0
  let d = parseDay(today)
  if (!set.has(today)) d = addDays(d, -1)
  while (set.has(dayKey(d))) {
    current++
    d = addDays(d, -1)
  }
  let best = 0
  let run = 0
  let prev: string | null = null
  for (const date of doneDates) {
    run = prev && dayKey(addDays(parseDay(prev), 1)) === date ? run + 1 : 1
    best = Math.max(best, run)
    prev = date
  }
  const created = dayKey(new Date(createdAt))
  const window = Math.max(1, Math.min(30, differenceInCalendarDays(parseDay(today), parseDay(created < today ? created : today)) + 1))
  const since = dayKey(addDays(parseDay(today), -(window - 1)))
  const recent = doneDates.filter((x) => x >= since && x <= today).length
  return { current, best, total: doneDates.length, rate30: recent / window, window }
}

export interface Milestone {
  habitId: string
  kind: 'streak' | 'total'
  n: number
  date: string
}

const STREAK_MARKS = [3, 7, 14, 21, 30, 60, 100, 180, 365]
const TOTAL_MARKS = [10, 25, 50, 100, 150, 200, 300, 365, 500, 750, 1000]

/** The first date each streak/total milestone was reached for one habit. */
export function milestonesFor(habitId: string, doneDates: string[]): Milestone[] {
  const out: Milestone[] = []
  const hitStreak = new Set<number>()
  let run = 0
  let prev: string | null = null
  doneDates.forEach((date, i) => {
    run = prev && dayKey(addDays(parseDay(prev), 1)) === date ? run + 1 : 1
    prev = date
    for (const m of STREAK_MARKS)
      if (run === m && !hitStreak.has(m)) {
        hitStreak.add(m)
        out.push({ habitId, kind: 'streak', n: m, date })
      }
    if (TOTAL_MARKS.includes(i + 1)) out.push({ habitId, kind: 'total', n: i + 1, date })
  })
  return out
}

/** Sorted unique done dates per habit. */
export function doneDatesByHabit(logs: HabitLog[]): Map<string, string[]> {
  const map = new Map<string, Set<string>>()
  for (const l of logs) {
    if (!l.done) continue
    if (!map.has(l.habitId)) map.set(l.habitId, new Set())
    map.get(l.habitId)!.add(l.date)
  }
  return new Map([...map].map(([k, v]) => [k, [...v].sort()]))
}
