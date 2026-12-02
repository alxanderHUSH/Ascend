import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { BUILTIN_EXERCISES } from '../data/exercises'
import { db, save, uid } from './db'
import { dayKey } from './dates'
import type { DistanceUnit, Exercise, Routine, SetEntry, WeightUnit, Workout, WorkoutExercise } from './types'
import { KG_PER_LB, KM_PER_MI } from './units'

/* ---------------- Units (storage is kg / km) ---------------- */

const round1 = (n: number) => Math.round(n * 10) / 10

export const kgToDisplay = (kg: number, unit: WeightUnit) => round1(unit === 'lb' ? kg / KG_PER_LB : kg)
export const displayToKg = (v: number, unit: WeightUnit) => (unit === 'lb' ? v * KG_PER_LB : v)
export const formatWeight = (kg: number | null, unit: WeightUnit) =>
  kg == null ? 'BW' : `${kgToDisplay(kg, unit).toLocaleString()} ${unit}`

export const kmToDisplay = (km: number, unit: DistanceUnit) => (unit === 'mi' ? km / KM_PER_MI : km)
export const displayToKm = (v: number, unit: DistanceUnit) => (unit === 'mi' ? v * KM_PER_MI : v)
export const formatDistance = (km: number | null | undefined, unit: DistanceUnit) =>
  km == null ? '–' : `${kmToDisplay(km, unit).toFixed(2)} ${unit}`

/** Pace as seconds per display unit (per mile or per km). */
export const paceSec = (durationMin: number | null | undefined, km: number | null | undefined, unit: DistanceUnit) => {
  if (!durationMin || !km) return null
  return (durationMin * 60) / kmToDisplay(km, unit)
}
export const formatPace = (sec: number | null, unit: DistanceUnit) => {
  if (sec == null || !isFinite(sec)) return '–'
  const m = Math.floor(sec / 60)
  const s = Math.round(sec % 60)
  return `${m}:${String(s === 60 ? 59 : s).padStart(2, '0')} /${unit}`
}
export const formatDuration = (min: number | null | undefined) => {
  if (!min) return '–'
  const h = Math.floor(min / 60)
  const m = Math.round(min % 60)
  return h ? `${h}h ${m}m` : `${m} min`
}

/* ---------------- Strength maths ---------------- */

/** Estimated one-rep max (Epley). Only meaningful for weighted sets of ~1–12 reps. */
export const e1rm = (kg: number | null, reps: number | null) => {
  if (!kg || !reps || reps < 1) return null
  return reps === 1 ? kg : kg * (1 + reps / 30)
}

export const isDone = (w: Workout) => w.status !== 'active'
export const doneSets = (we: WorkoutExercise) => we.sets.filter((s) => s.done)

export const volumeKg = (we: WorkoutExercise) =>
  doneSets(we).reduce((s, x) => s + (x.weightKg ?? 0) * (x.reps ?? 0), 0)

export interface Bests {
  weight: number | null
  e1rm: number | null
  reps: number | null // most reps in one set (useful for bodyweight work)
  volume: number | null // best single-session volume
}

export function bestsOf(list: WorkoutExercise[]): Bests {
  const b: Bests = { weight: null, e1rm: null, reps: null, volume: null }
  for (const we of list) {
    const v = volumeKg(we)
    if (v && (b.volume == null || v > b.volume)) b.volume = v
    for (const s of doneSets(we)) {
      if (s.weightKg != null && (b.weight == null || s.weightKg > b.weight)) b.weight = s.weightKg
      const e = e1rm(s.weightKg, s.reps)
      if (e != null && (b.e1rm == null || e > b.e1rm)) b.e1rm = e
      if (s.reps != null && (b.reps == null || s.reps > b.reps)) b.reps = s.reps
    }
  }
  return b
}

/* ---------------- Exercises ---------------- */

export function useExercises() {
  const custom = useLiveQuery(() => db.exercises.toArray(), [])
  if (!custom) return undefined
  const all = [...BUILTIN_EXERCISES, ...custom].sort((a, b) => a.name.localeCompare(b.name))
  const byId = new Map(all.map((e) => [e.id, e]))
  return { all, byId }
}

export const UNKNOWN_EXERCISE = (id: string): Exercise => ({
  id,
  createdAt: 0,
  updatedAt: 0,
  name: 'Deleted exercise',
  muscles: [],
  equipment: 'Other',
  type: 'Strength',
  instructions: '',
  custom: true,
})

/* ---------------- History ---------------- */

const chronological = (a: Workout, b: Workout) =>
  a.date === b.date ? (a.startedAt ?? a.createdAt) - (b.startedAt ?? b.createdAt) : a.date.localeCompare(b.date)

export async function strengthHistory(): Promise<Workout[]> {
  const rows = await db.workouts.where('kind').equals('strength').toArray()
  return rows.filter(isDone).sort(chronological)
}

export interface ExerciseSession {
  workoutId: string
  date: string
  workoutName: string
  entry: WorkoutExercise
}

/** Every completed session of one exercise, oldest first. */
export function sessionsFor(history: Workout[], exerciseId: string): ExerciseSession[] {
  const out: ExerciseSession[] = []
  for (const w of history)
    for (const we of w.exercises ?? [])
      if (we.exerciseId === exerciseId && doneSets(we).length)
        out.push({ workoutId: w.id, date: w.date, workoutName: w.name, entry: we })
  return out
}

/** The most recent completed session of an exercise before the given workout. */
export function useLastPerformance(exerciseIds: string[], current: Workout | undefined) {
  const key = exerciseIds.join(',')
  return useLiveQuery(async () => {
    if (!current) return {}
    const history = (await strengthHistory()).filter((w) => w.id !== current.id && chronological(w, current) < 0)
    const map: Record<string, ExerciseSession | undefined> = {}
    for (const id of exerciseIds) {
      const s = sessionsFor(history, id)
      map[id] = s[s.length - 1]
    }
    return map
  }, [key, current?.id, current?.date])
}

export interface PR {
  exerciseId: string
  kind: 'weight' | 'e1rm' | 'reps'
  value: number
}

/** Personal records set in `workout`, compared with every completed workout before it. */
export function prsIn(workout: Workout, history: Workout[]): PR[] {
  const before = history.filter((w) => w.id !== workout.id && chronological(w, workout) < 0)
  const prs: PR[] = []
  for (const we of workout.exercises ?? []) {
    if (!doneSets(we).length) continue
    const prevSessions = sessionsFor(before, we.exerciseId).map((s) => s.entry)
    if (!prevSessions.length) continue // first time doing it is a baseline, not a record
    const prev = bestsOf(prevSessions)
    const now = bestsOf([we])
    if (now.weight != null && prev.weight != null && now.weight > prev.weight)
      prs.push({ exerciseId: we.exerciseId, kind: 'weight', value: now.weight })
    else if (now.e1rm != null && prev.e1rm != null && now.e1rm > prev.e1rm + 0.01)
      prs.push({ exerciseId: we.exerciseId, kind: 'e1rm', value: now.e1rm })
    else if (now.weight == null && now.reps != null && prev.reps != null && now.reps > prev.reps)
      prs.push({ exerciseId: we.exerciseId, kind: 'reps', value: now.reps })
  }
  return prs
}

/* ---------------- Workout lifecycle ---------------- */

const newSet = (): SetEntry => ({ id: uid(), weightKg: null, reps: null, done: false })

export const newWorkoutExercise = (exerciseId: string, sets = 3): WorkoutExercise => ({
  id: uid(),
  exerciseId,
  sets: Array.from({ length: Math.max(1, sets) }, newSet),
  notes: '',
})

export { newSet }

export async function startWorkout(routine?: Routine): Promise<string> {
  const id = uid()
  await save<Workout>('workouts', {
    id,
    date: dayKey(),
    kind: 'strength',
    name: routine?.name ?? 'Workout',
    status: 'active',
    startedAt: Date.now(),
    endedAt: null,
    durationMin: null,
    notes: '',
    source: 'manual',
    routineId: routine?.id ?? null,
    exercises: routine?.exercises.map((re) => newWorkoutExercise(re.exerciseId, re.sets)) ?? [],
  })
  return id
}

export async function finishWorkout(w: Workout) {
  const endedAt = Date.now()
  const live = w.startedAt && w.date === dayKey(new Date(w.startedAt))
  // Drop sets that were never touched so history stays clean.
  const exercises = (w.exercises ?? [])
    .map((we) => ({ ...we, sets: we.sets.filter((s) => s.done || s.reps != null || s.weightKg != null) }))
    .filter((we) => we.sets.length)
  await save<Workout>('workouts', {
    ...w,
    status: 'done',
    endedAt,
    exercises,
    durationMin: w.durationMin ?? (live && w.startedAt ? Math.max(1, Math.round((endedAt - w.startedAt) / 60000)) : null),
  })
}

export function useActiveWorkout() {
  return useLiveQuery(() => db.workouts.where('status').equals('active').first(), [])
}

/* ---------------- Chart colours from the active theme ---------------- */

export function useThemeColors() {
  const read = () => {
    const cs = getComputedStyle(document.documentElement)
    const v = (n: string) => cs.getPropertyValue(n).trim()
    return { accent: v('--accent'), accent2: v('--accent-2'), text2: v('--text-2'), border: v('--border'), track: v('--track'), card: v('--card'), bg2: v('--bg-2'), text: v('--text') }
  }
  const [c, setC] = useState(read)
  useEffect(() => {
    const mo = new MutationObserver(() => setC(read()))
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] })
    return () => mo.disconnect()
  }, [])
  return c
}

/** Read-modify-write a workout inside a transaction so rapid edits never overwrite each other. */
export async function mutateWorkout(id: string, fn: (w: Workout) => Workout) {
  await db.transaction('rw', db.workouts, async () => {
    const w = await db.workouts.get(id)
    if (!w) return
    await db.workouts.put({ ...fn(structuredClone(w)), updatedAt: Date.now() })
  })
}
