import { useEffect, useState } from 'react'
import { db, remove, save, uid } from './db'
import { supabase } from './supabase'
import type { PhotoPose, ProgressPhoto } from './types'

/**
 * Progress photos.
 *
 * - Every image is re-encoded on the device (max 1600 px JPEG plus a 480 px thumbnail).
 *   Re-encoding also strips EXIF metadata such as GPS location.
 * - The images are kept in the local `photoBlobs` table, so photos work offline and
 *   without an account.
 * - When signed in, the images also go to the private `progress-photos` bucket at
 *   `<user id>/<photo id>.jpg`, and storage policies let only that user read them.
 *   Only the small metadata record syncs through `records`.
 * - Nothing here inspects, scores or analyses the image content.
 */

export const BUCKET = 'progress-photos'
const FULL_MAX = 1600
const THUMB_MAX = 480

export const POSES: { value: PhotoPose; label: string }[] = [
  { value: 'front', label: 'Front' },
  { value: 'side', label: 'Side' },
  { value: 'back', label: 'Back' },
  { value: 'other', label: 'Other' },
]

const paths = (userId: string, id: string) => ({ full: `${userId}/${id}.jpg`, thumb: `${userId}/${id}_thumb.jpg` })

async function loadImage(file: Blob): Promise<HTMLImageElement> {
  const url = URL.createObjectURL(file)
  try {
    const img = new Image()
    img.src = url
    await img.decode()
    return img
  } catch {
    throw new Error('This image format could not be read. Try a JPEG or PNG photo.')
  } finally {
    // The decoded bitmap stays usable for drawing after the URL is revoked.
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }
}

function encode(img: HTMLImageElement, max: number, quality: number): Promise<{ blob: Blob; width: number; height: number }> {
  // naturalWidth/Height already reflect EXIF orientation in current browsers.
  const scale = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight))
  const width = Math.round(img.naturalWidth * scale)
  const height = Math.round(img.naturalHeight * scale)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Could not process the image on this device.')
  ctx.drawImage(img, 0, 0, width, height)
  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve({ blob: b, width, height }) : reject(new Error('Could not process the image.'))), 'image/jpeg', quality),
  )
}

export async function addPhoto(file: File, date: string, pose: PhotoPose, note = ''): Promise<ProgressPhoto> {
  const img = await loadImage(file)
  const full = await encode(img, FULL_MAX, 0.86)
  const thumb = await encode(img, THUMB_MAX, 0.8)
  const id = uid()
  await db.photoBlobs.put({ id, full: full.blob, thumb: thumb.blob })
  // Ask the browser not to evict photos under storage pressure (best effort).
  navigator.storage?.persist?.().catch(() => {})
  return save<ProgressPhoto>('photos', { id, date, pose, note, width: full.width, height: full.height, uploaded: false })
}

async function currentUserId(): Promise<string | null> {
  if (!supabase) return null
  const { data } = await supabase.auth.getSession()
  return data.session?.user.id ?? null
}

const PENDING_DELETES = 'photoDeletes'

async function pendingDeletes(): Promise<string[]> {
  const v = (await db.meta.get(PENDING_DELETES))?.value
  return typeof v === 'string' && v ? v.split(',') : []
}

export async function deletePhoto(photo: ProgressPhoto) {
  await remove('photos', photo.id)
  await db.photoBlobs.delete(photo.id)
  if (!photo.uploaded) return
  const userId = await currentUserId()
  const ok =
    userId &&
    !(await supabase!.storage.from(BUCKET).remove(Object.values(paths(userId, photo.id))).catch(() => ({ error: true }))).error
  if (!ok) {
    // Offline or signed out: delete the cloud copy on the next sync.
    const list = await pendingDeletes()
    await db.meta.put({ key: PENDING_DELETES, value: [...new Set([...list, photo.id])].join(',') })
  }
}

/**
 * Upload photos that only exist on this device, and finish deletes made while offline.
 * Runs before each record sync, so the `uploaded` flag travels with the same sync.
 */
export async function uploadPendingPhotos(): Promise<{ uploaded: number; failed: number }> {
  const userId = await currentUserId()
  if (!userId) return { uploaded: 0, failed: 0 }
  const owner = (await db.meta.get('owner'))?.value
  if (owner && owner !== userId) return { uploaded: 0, failed: 0 }
  const store = supabase!.storage.from(BUCKET)

  const dels = await pendingDeletes()
  if (dels.length) {
    const { error } = await store.remove(dels.flatMap((id) => Object.values(paths(userId, id))))
    if (!error) await db.meta.delete(PENDING_DELETES)
  }

  let uploaded = 0
  let failed = 0
  const todo = (await db.photos.toArray()).filter((p) => !p.uploaded)
  for (const p of todo) {
    const blobs = await db.photoBlobs.get(p.id)
    if (!blobs?.full || !blobs.thumb) continue // added on another device that hasn't uploaded yet
    const where = paths(userId, p.id)
    const put = async (path: string, blob: Blob) => {
      const { error } = await store.upload(path, blob, { contentType: 'image/jpeg', upsert: false, cacheControl: '31536000' })
      // A retry after a partial upload finds the file already there; that's fine.
      if (error && !/exist|duplicate/i.test(error.message)) throw error
    }
    try {
      await put(where.full, blobs.full)
      await put(where.thumb, blobs.thumb)
      const latest = await db.photos.get(p.id)
      if (latest) await save<ProgressPhoto>('photos', { ...latest, uploaded: true })
      uploaded++
    } catch {
      failed++
    }
  }
  return { uploaded, failed }
}

/** Drop cached images whose photo was deleted (e.g. on another device). */
export async function cleanupPhotoBlobs() {
  const ids = new Set(await db.photos.toCollection().primaryKeys())
  const cached = await db.photoBlobs.toCollection().primaryKeys()
  const orphans = cached.filter((id) => !ids.has(id))
  if (orphans.length) await db.photoBlobs.bulkDelete(orphans)
}

/** Remove every photo this account has in cloud storage (used by "Delete cloud data"). */
export async function deleteAllCloudPhotos(): Promise<void> {
  const userId = await currentUserId()
  if (!userId) return
  const store = supabase!.storage.from(BUCKET)
  for (;;) {
    const { data, error } = await store.list(userId, { limit: 1000 })
    if (error) throw error
    if (!data?.length) return
    const { error: e2 } = await store.remove(data.map((f) => `${userId}/${f.name}`))
    if (e2) throw e2
    if (data.length < 1000) return
  }
}

export type PhotoState = 'loading' | 'ready' | 'waiting' | 'signin' | 'error'

/**
 * Object URL for a photo's thumbnail or full image: from the local cache, otherwise
 * downloaded from private storage and cached.
 */
export function usePhotoSrc(photo: ProgressPhoto | undefined, kind: 'thumb' | 'full'): { url: string | null; state: PhotoState } {
  const [res, setRes] = useState<{ url: string | null; state: PhotoState }>({ url: null, state: 'loading' })
  const id = photo?.id
  const uploaded = photo?.uploaded
  useEffect(() => {
    if (!id) return
    let url: string | null = null
    let cancelled = false
    const show = (blob: Blob) => {
      if (cancelled) return
      url = URL.createObjectURL(blob)
      setRes({ url, state: 'ready' })
    }
    ;(async () => {
      setRes({ url: null, state: 'loading' })
      const cached = await db.photoBlobs.get(id)
      if (cached?.[kind]) return show(cached[kind]!)
      if (!uploaded) return !cancelled && setRes({ url: null, state: 'waiting' })
      const userId = await currentUserId()
      if (!userId) return !cancelled && setRes({ url: null, state: 'signin' })
      const { data, error } = await supabase!.storage.from(BUCKET).download(paths(userId, id)[kind])
      if (error || !data) return !cancelled && setRes({ url: null, state: 'error' })
      // Merge into the cache without dropping the other size.
      await db.transaction('rw', db.photoBlobs, async () => {
        const cur = (await db.photoBlobs.get(id)) ?? { id }
        await db.photoBlobs.put({ ...cur, [kind]: data })
      })
      show(data)
    })()
    return () => {
      cancelled = true
      if (url) URL.revokeObjectURL(url)
    }
  }, [id, uploaded, kind])
  return res
}

/** The full-size image as a Blob, for saving to the device. */
export async function photoBlob(photo: ProgressPhoto): Promise<Blob | null> {
  const cached = await db.photoBlobs.get(photo.id)
  if (cached?.full) return cached.full
  const userId = await currentUserId()
  if (!userId || !photo.uploaded) return null
  const { data } = await supabase!.storage.from(BUCKET).download(paths(userId, photo.id).full)
  return data ?? null
}
