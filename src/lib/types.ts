/** Every stored record carries these fields so it can be synced and de-duplicated. */
export interface BaseRecord {
  id: string
  createdAt: number
  updatedAt: number
}

/** Where a reading came from. Shown in the UI so manual vs. Apple Health data is always distinguishable. */
export type DataSource = 'manual' | 'apple_health'

export type ThemeChoice = 'redblack' | 'bluewhite' | 'system'
export type WeightUnit = 'lb' | 'kg'
export type DistanceUnit = 'mi' | 'km'
export type VolumeUnit = 'oz' | 'ml'

export type DashboardCardId =
  | 'motivation'
  | 'workout'
  | 'nutrition'
  | 'water'
  | 'sleep'
  | 'activity'
  | 'habits'
  | 'consistency'
  | 'reminders'
  | 'health'

export interface DashboardCardPref {
  id: DashboardCardId
  visible: boolean
}

export type ReminderType =
  | 'checkin'
  | 'workout'
  | 'water'
  | 'meal'
  | 'grocery'
  | 'sleep'
  | 'review'
  | 'motivation'

export interface Reminder {
  id: string
  type: ReminderType
  label: string
  time: string // "HH:mm" local
  days: number[] // 0 = Sunday … 6 = Saturday
  enabled: boolean
}

export interface Goals {
  waterMl: number
  sleepHours: number
  workoutsPerWeek: number
  steps: number | null
  calories: number | null
  proteinG: number | null
  carbsG: number | null
  fatG: number | null
  fiberG: number | null
}

export interface Settings extends BaseRecord {
  id: 'me'
  name: string
  onboarded: boolean
  theme: ThemeChoice
  units: { weight: WeightUnit; distance: DistanceUnit; volume: VolumeUnit }
  goals: Goals
  waterServingsMl: number[]
  dashboard: DashboardCardPref[]
  reminders: Reminder[]
}

export interface Why extends BaseRecord {
  id: 'me'
  whyStarted: string
  accomplish: string
  motivates: string
  habitsToBuild: string
  lowMotivation: string
}

export interface WaterLog extends BaseRecord {
  date: string // yyyy-MM-dd (local)
  at: number
  ml: number
  source: DataSource
}

export interface Habit extends BaseRecord {
  name: string
  order: number
  archived: boolean
}

export interface HabitLog extends BaseRecord {
  habitId: string
  date: string
  done: boolean
}

export interface SleepLog extends BaseRecord {
  date: string // the morning the sleep ended
  hours: number
  quality: number | null // 1–5
  energy: number | null // 1–5
  soreness: number | null // 1–5
  notes: string
  source: DataSource
}

/** Defined now so the dashboard can read it; the logging UI ships in Stage 2. */
export interface Workout extends BaseRecord {
  date: string
  kind: 'strength' | 'cardio'
  name: string
  startedAt: number | null
  durationMin: number | null
  notes: string
  source: DataSource
  externalId?: string
}

/** Defined now so the dashboard can read it; the logging UI ships in Stage 2. */
export interface FoodEntry extends BaseRecord {
  date: string
  meal: 'breakfast' | 'lunch' | 'dinner' | 'snack'
  name: string
  serving: string
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number | null
}

/** Daily Apple Health aggregates (Stage 3). Only ever written by the iOS HealthKit bridge. */
export interface HealthDaily extends BaseRecord {
  date: string
  metric: 'steps' | 'distance_km' | 'active_kcal' | 'exercise_min' | 'stand_hours' | 'resting_hr' | 'hrv_ms' | 'resp_rate'
  value: number
  source: 'apple_health'
}

export interface Tombstone {
  key: string // `${table}:${id}`
  table: string
  id: string
  deletedAt: number
}

export interface SyncMeta {
  key: string
  value: string | number | null
}
