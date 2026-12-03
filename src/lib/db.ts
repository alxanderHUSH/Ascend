import Dexie, { type EntityTable } from 'dexie'
import type {
  BaseRecord,
  Food,
  FoodEntry,
  GroceryList,
  PlannedMeal,
  SavedMeal,
  Habit,
  HabitLog,
  HealthDaily,
  Settings,
  SleepLog,
  SyncMeta,
  Tombstone,
  WaterLog,
  Why,
  BodyEntry,
  ProgressPhoto,
  PhotoBlob,
  DailyCheckin,
  Workout,
  Exercise,
  Routine,
} from './types'

/**
 * Local-first database (IndexedDB). This is the source of truth on each device:
 * it works offline, survives reloads, and receives Apple Health data (via the iPhone Shortcut) through sync.
 * When cloud sync is configured, `sync.ts` mirrors these tables to Supabase.
 */
class AscendDB extends Dexie {
  settings!: EntityTable<Settings, 'id'>
  why!: EntityTable<Why, 'id'>
  water!: EntityTable<WaterLog, 'id'>
  habits!: EntityTable<Habit, 'id'>
  habitLogs!: EntityTable<HabitLog, 'id'>
  sleep!: EntityTable<SleepLog, 'id'>
  workouts!: EntityTable<Workout, 'id'>
  food!: EntityTable<FoodEntry, 'id'>
  healthDaily!: EntityTable<HealthDaily, 'id'>
  exercises!: EntityTable<Exercise, 'id'>
  routines!: EntityTable<Routine, 'id'>
  foods!: EntityTable<Food, 'id'>
  savedMeals!: EntityTable<SavedMeal, 'id'>
  groceryLists!: EntityTable<GroceryList, 'id'>
  mealPlan!: EntityTable<PlannedMeal, 'id'>
  body!: EntityTable<BodyEntry, 'id'>
  photos!: EntityTable<ProgressPhoto, 'id'>
  photoBlobs!: EntityTable<PhotoBlob, 'id'>
  checkins!: EntityTable<DailyCheckin, 'id'>
  tombstones!: EntityTable<Tombstone, 'key'>
  meta!: EntityTable<SyncMeta, 'key'>

  constructor() {
    super('ascend')
    this.version(1).stores({
      settings: 'id, updatedAt',
      why: 'id, updatedAt',
      water: 'id, date, updatedAt',
      habits: 'id, order, updatedAt',
      habitLogs: 'id, date, habitId, &[habitId+date], updatedAt',
      sleep: 'id, date, updatedAt',
      workouts: 'id, date, kind, updatedAt',
      food: 'id, date, meal, updatedAt',
      healthDaily: 'id, date, metric, &[date+metric], updatedAt',
      tombstones: 'key, deletedAt',
      meta: 'key',
    })
    // Stage 2: custom exercises and routines.
    this.version(2).stores({
      exercises: 'id, name, updatedAt',
      routines: 'id, order, updatedAt',
      workouts: 'id, date, kind, status, routineId, updatedAt',
    })
    // Stage 2B: nutrition.
    this.version(3).stores({
      food: 'id, date, meal, foodId, updatedAt',
      foods: 'id, name, sourceId, lastUsedAt, updatedAt',
      savedMeals: 'id, name, updatedAt',
      groceryLists: 'id, updatedAt',
      mealPlan: 'id, date, foodId, updatedAt',
    })
    // Stage 4: body check-ins and progress photos (blobs are a local-only cache).
    this.version(4).stores({
      body: 'id, date, updatedAt',
      photos: 'id, date, updatedAt',
      photoBlobs: 'id',
    })
    // Stage 5: daily check-ins. (`coach` held AI coach messages; the feature was removed
    // but the table stays declared so existing installs upgrade cleanly. It is unused.)
    this.version(5).stores({
      coach: 'id, date, kind, createdAt, updatedAt',
      checkins: 'id, date, updatedAt',
    })
  }
}

export const db = new AscendDB()

/** Tables that hold user data and take part in sync/export. */
export const SYNCED_TABLES = [
  'settings',
  'why',
  'water',
  'habits',
  'habitLogs',
  'sleep',
  'workouts',
  'food',
  'healthDaily',
  'exercises',
  'routines',
  'foods',
  'savedMeals',
  'groceryLists',
  'mealPlan',
  'body',
  'photos',
  'checkins',
] as const
export type SyncedTable = (typeof SYNCED_TABLES)[number]

export function uid(): string {
  return crypto.randomUUID()
}

type Table = SyncedTable

/** Insert or update a record, stamping timestamps. All app writes go through here. */
export async function save<T extends BaseRecord>(
  table: Table,
  record: Omit<T, 'createdAt' | 'updatedAt'> & Partial<BaseRecord>,
): Promise<T> {
  const now = Date.now()
  const full = { ...record, createdAt: record.createdAt ?? now, updatedAt: now } as T
  await (db.table(table) as Dexie.Table<T, string>).put(full)
  return full
}

/** Delete a record and leave a tombstone so the deletion syncs to other devices. */
export async function remove(table: Table, id: string): Promise<void> {
  await db.transaction('rw', db.table(table), db.tombstones, async () => {
    await db.table(table).delete(id)
    await db.tombstones.put({ key: `${table}:${id}`, table, id, deletedAt: Date.now() })
  })
}
