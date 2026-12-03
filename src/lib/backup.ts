import { db, SYNCED_TABLES } from './db'

const FORMAT = 'ascend-backup'
const VERSION = 1

/** Full JSON export of every user table. Photo images are not included (save them from the Photos page); their dates, poses and notes are. */
export async function exportAll(): Promise<Blob> {
  const tables: Record<string, unknown[]> = {}
  for (const t of SYNCED_TABLES) tables[t] = await db.table(t).toArray()
  const payload = { format: FORMAT, version: VERSION, exportedAt: new Date().toISOString(), tables }
  return new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' })
}

export function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/** Restore a backup. Records are merged by id; the newer `updatedAt` wins. */
export async function importAll(file: File): Promise<number> {
  let data: { format?: string; tables?: Record<string, unknown> }
  try {
    data = JSON.parse(await file.text())
  } catch {
    throw new Error('This file is not an Ascend backup.')
  }
  if (data?.format !== FORMAT || !data.tables || typeof data.tables !== 'object') {
    throw new Error('This file is not an Ascend backup.')
  }
  let count = 0
  const now = Date.now()
  await db.transaction('rw', [...SYNCED_TABLES.map((t) => db.table(t)), db.tombstones], async () => {
    for (const t of SYNCED_TABLES) {
      const rows = (data.tables![t] ?? []) as { id: string; updatedAt: number }[]
      if (!Array.isArray(rows)) continue
      for (const row of rows) {
        if (!row || typeof row.id !== 'string') continue
        const existing = await db.table(t).get(row.id)
        if (existing && (existing.updatedAt ?? 0) > (row.updatedAt ?? 0)) continue
        // A record that isn't on this device (e.g. deleted since the backup) is brought back as a
        // fresh change, so sync uploads it instead of re-applying the old deletion.
        await db.table(t).put(existing ? row : { ...row, updatedAt: now })
        await db.tombstones.delete(`${t}:${row.id}`)
        count++
      }
    }
  })
  return count
}

/** Permanently erase everything stored on this device. */
export async function wipeLocal() {
  await db.delete()
  try {
    localStorage.removeItem('ascend.theme')
  } catch {
    /* ignore */
  }
}
