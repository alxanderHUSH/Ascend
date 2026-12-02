import { db, SYNCED_TABLES, type SyncedTable } from './db'
import { supabase } from './supabase'

/**
 * Two-way sync between the local IndexedDB store and Supabase.
 *
 * Cloud model: one `records` table keyed by (user_id, collection, id) holding the
 * record as JSON. `server_updated_at` is set by a database trigger and is used as the
 * pull cursor (immune to device clock skew). Conflicts resolve last-write-wins on the
 * record's own `updatedAt`. Deletions travel as `deleted = true` rows.
 *
 * Apple Health records use ids derived from HealthKit's own UUIDs (e.g. `hk_<uuid>`),
 * so importing the same workout on two devices converges on one row instead of duplicating.
 */

const PAGE = 500

async function getMeta(key: string) {
  return (await db.meta.get(key))?.value ?? null
}
async function setMeta(key: string, value: string | number | null) {
  await db.meta.put({ key, value })
}

export interface SyncResult {
  pushed: number
  pulled: number
}

export async function syncNow(): Promise<SyncResult> {
  if (!supabase) throw new Error('Cloud sync is not configured.')
  const { data: auth } = await supabase.auth.getUser()
  const user = auth.user
  if (!user) throw new Error('Sign in to sync.')

  // Data from a different account must never be pushed under this one.
  const owner = await getMeta('owner')
  if (owner && owner !== user.id) {
    throw new Error('This device holds data from another account. Export or erase it first.')
  }
  await setMeta('owner', user.id)

  const lastPush = Number((await getMeta('lastPush')) ?? 0)
  const pushStartedAt = Date.now()
  let pushed = 0

  // ---- Push local changes ----
  for (const table of SYNCED_TABLES) {
    const rows = await db.table(table).where('updatedAt').above(lastPush).toArray()
    for (let i = 0; i < rows.length; i += PAGE) {
      const batch = rows.slice(i, i + PAGE).map((r) => ({
        user_id: user.id,
        collection: table,
        id: r.id,
        data: r,
        client_updated_at: r.updatedAt,
        deleted: false,
      }))
      const { error } = await supabase.from('records').upsert(batch)
      if (error) throw error
      pushed += batch.length
    }
  }
  const tombs = await db.tombstones.where('deletedAt').above(lastPush).toArray()
  for (let i = 0; i < tombs.length; i += PAGE) {
    const batch = tombs.slice(i, i + PAGE).map((t) => ({
      user_id: user.id,
      collection: t.table,
      id: t.id,
      data: null,
      client_updated_at: t.deletedAt,
      deleted: true,
    }))
    const { error } = await supabase.from('records').upsert(batch)
    if (error) throw error
    pushed += batch.length
  }

  // ---- Pull remote changes ----
  let cursor = ((await getMeta('pullCursor')) as string | null) ?? '1970-01-01T00:00:00Z'
  let pulled = 0
  for (;;) {
    const { data, error } = await supabase
      .from('records')
      .select('collection,id,data,client_updated_at,deleted,server_updated_at')
      .gt('server_updated_at', cursor)
      .order('server_updated_at', { ascending: true })
      .limit(PAGE)
    if (error) throw error
    if (!data?.length) break
    await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db.tombstones], async () => {
      for (const row of data) {
        if (!(SYNCED_TABLES as readonly string[]).includes(row.collection)) continue
        const t = db.table(row.collection as SyncedTable)
        const local = await t.get(row.id)
        const localTs = local?.updatedAt ?? 0
        if (row.deleted) {
          if (local && localTs <= row.client_updated_at) {
            await t.delete(row.id)
            pulled++
          }
        } else if (!local || localTs < row.client_updated_at) {
          await t.put(row.data)
          pulled++
        }
      }
    })
    cursor = data[data.length - 1].server_updated_at
    if (data.length < PAGE) break
  }

  // Rows pulled above were written with their original updatedAt, so they won't re-push.
  await setMeta('pullCursor', cursor)
  await setMeta('lastPush', pushStartedAt - 1)
  await setMeta('lastSyncAt', Date.now())
  return { pushed, pulled }
}

export async function lastSyncAt(): Promise<number | null> {
  const v = await getMeta('lastSyncAt')
  return typeof v === 'number' ? v : null
}
