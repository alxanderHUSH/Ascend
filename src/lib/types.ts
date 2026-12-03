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
  | 'progress'
  | 'coach'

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
  favoriteExercises: string[]
  cardioActivities: string[] // user-added custom cardio types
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

/* ---------------- Training ---------------- */

export type MuscleGroup =
  | 'Chest'
  | 'Back'
  | 'Shoulders'
  | 'Biceps'
  | 'Triceps'
  | 'Forearms'
  | 'Core'
  | 'Quads'
  | 'Hamstrings'
  | 'Glutes'
  | 'Calves'
  | 'Full body'

export type Equipment = 'Barbell' | 'Dumbbell' | 'Machine' | 'Cable' | 'Bodyweight' | 'Kettlebell' | 'Band' | 'Other'
export type ExerciseType = 'Strength' | 'Cardio' | 'Mobility'

/** Built-in exercises live in code (src/data/exercises.ts); custom ones in this table. */
export interface Exercise extends BaseRecord {
  name: string
  muscles: MuscleGroup[] // first entry = primary target
  equipment: Equipment
  type: ExerciseType
  instructions: string
  videoUrl?: string
  custom: boolean
}

export interface SetEntry {
  id: string
  weightKg: number | null // null = bodyweight / unweighted
  reps: number | null
  done: boolean
}

export interface WorkoutExercise {
  id: string
  exerciseId: string
  sets: SetEntry[]
  notes: string
}

export interface RoutineExercise {
  id: string
  exerciseId: string
  sets: number
  reps: string // target, e.g. "8-10"
}

export interface Routine extends BaseRecord {
  name: string
  focus: string // e.g. "Push", "Upper body"
  days: number[] // planned weekdays, 0 = Sunday
  exercises: RoutineExercise[]
  order: number
  archived: boolean
}

export interface Workout extends BaseRecord {
  date: string
  kind: 'strength' | 'cardio'
  name: string
  status?: 'active' | 'done' // undefined = done (older/imported records)
  startedAt: number | null
  endedAt?: number | null
  durationMin: number | null
  notes: string
  source: DataSource
  externalId?: string // HealthKit workout UUID for de-duplication
  // strength
  routineId?: string | null
  exercises?: WorkoutExercise[]
  // cardio
  activity?: string // 'Running' | 'Walking' | 'Cycling' | custom
  distanceKm?: number | null
  avgHr?: number | null
  energyKcal?: number | null
}

/** Defined now so the dashboard can read it; the logging UI ships in Stage 2. */
export type Meal = 'breakfast' | 'lunch' | 'dinner' | 'snack'

/** Nutrients for a fixed amount of food (per 100 g on a Food, or totals on an entry). */
export interface Nutrients {
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number | null
  sugarG?: number | null
  sodiumMg?: number | null
}

export type FoodSource = 'usda' | 'label' | 'custom'
export type GroceryCategory =
  | 'Produce'
  | 'Meat & seafood'
  | 'Dairy & eggs'
  | 'Grains & bread'
  | 'Pantry'
  | 'Frozen'
  | 'Drinks'
  | 'Other'

export interface ServingOption {
  label: string
  grams: number
}

/** A food the user has used, saved or added. Nutrients are stored per 100 g so any gram amount can be computed. */
export interface Food extends BaseRecord {
  name: string
  brand: string | null
  source: FoodSource
  /** USDA FoodData Central id, when it came from the database. */
  sourceId: string | null
  /** 'generic' = USDA Foundation / SR Legacy reference foods; 'branded' = packaged products. */
  kind: 'generic' | 'branded' | 'custom'
  per100g: Nutrients
  servings: ServingOption[]
  ingredients: string | null
  /** On the user's own "My food list" (meal planning only picks from these). */
  onMyList: boolean
  favorite: boolean
  category: GroceryCategory
  lastUsedAt: number | null
}

export interface FoodEntry extends BaseRecord {
  date: string
  meal: Meal
  name: string
  /** Human readable amount, e.g. "150 g" or "1 cup (240 g)". */
  serving: string
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number | null
  /** Set when logged from a saved food; totals above are already computed for `grams`. */
  foodId?: string | null
  grams?: number | null
}

export interface SavedMealItem {
  foodId: string | null
  name: string
  grams: number | null
  serving: string
  nutrients: Nutrients
}

export interface SavedMeal extends BaseRecord {
  name: string
  items: SavedMealItem[]
}

export interface GroceryItem {
  id: string
  name: string
  qty: string
  category: GroceryCategory
  checked: boolean
  foodId?: string | null
}

export interface GroceryList extends BaseRecord {
  name: string
  items: GroceryItem[]
  /** Reusable lists stay in the "saved" section; the active one is shown first. */
  active: boolean
}

/** One planned food in the weekly meal plan. */
export interface PlannedMeal extends BaseRecord {
  date: string
  meal: Meal
  foodId: string
  grams: number
}

/** Daily Apple Health aggregates (Stage 3). Written by the Apple Health Shortcut via the ingest_health database function. */
export interface HealthDaily extends BaseRecord {
  date: string
  metric: 'steps' | 'distance_km' | 'active_kcal' | 'exercise_min' | 'stand_hours' | 'resting_hr' | 'hrv_ms' | 'resp_rate' | 'sleep_hours'
  value: number
  source: 'apple_health'
}

/* ---------------- Progress (Stage 4) ---------------- */

/** Body measurements are stored in cm and shown in inches when the weight unit is lb. */
export type MeasurementKey = 'neck' | 'chest' | 'waist' | 'hips' | 'arm' | 'thigh' | 'calf'

/** One optional body check-in per day. Id is `body_<date>` so devices converge on one row. */
export interface BodyEntry extends BaseRecord {
  date: string
  weightKg: number | null
  bodyFatPct: number | null
  muscleKg: number | null
  measurementsCm: Partial<Record<MeasurementKey, number>>
  notes: string
}

export type PhotoPose = 'front' | 'side' | 'back' | 'other'

/**
 * Progress photo metadata (synced). The image itself lives in the local `photoBlobs`
 * table and, when signed in, in the private `progress-photos` storage bucket.
 */
export interface ProgressPhoto extends BaseRecord {
  date: string
  pose: PhotoPose
  note: string
  width: number
  height: number
  /** True once the image is in private cloud storage. */
  uploaded: boolean
}

/** Local-only image cache for progress photos. Never synced as a record. */
export interface PhotoBlob {
  id: string
  full?: Blob
  thumb?: Blob
}

/* ---------------- Coach (Stage 5) ---------------- */

export type CoachKind = 'chat' | 'checkin' | 'daily' | 'review' | 'tough_day' | 'patterns'

/** One message in the coach conversation. Synced so the conversation follows you across devices. */
export interface CoachMessage extends BaseRecord {
  role: 'user' | 'assistant'
  text: string
  kind: CoachKind
  /** Local day the message belongs to (used for the daily message and check-ins). */
  date: string
}

/** Optional daily check-in. Id is `checkin_<date>`: one per day. */
export interface DailyCheckin extends BaseRecord {
  date: string
  mood: number // 1–5
  energy: number // 1–5
  stress: number | null // 1–5
  focus: string
  note: string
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
