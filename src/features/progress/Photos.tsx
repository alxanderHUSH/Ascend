import { format, startOfWeek } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { Camera, CloudOff, CloudUpload, Columns2, Download, ImageOff, Loader2, Lock, Trash2, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Button, cx, Field, IconButton, Input, Note, PageHeader, Segmented, Sheet, TextArea } from '../../components/ui'
import { downloadBlob } from '../../lib/backup'
import { useAuth } from '../../lib/auth'
import { db, save } from '../../lib/db'
import { dayKey, parseDay } from '../../lib/dates'
import { addPhoto, deletePhoto, photoBlob, POSES, usePhotoSrc } from '../../lib/photos'
import type { PhotoPose, ProgressPhoto } from '../../lib/types'

export function PhotosPage() {
  const photos = useLiveQuery(() => db.photos.orderBy('date').reverse().toArray(), [])
  const { configured, session, sync } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [files, setFiles] = useState<File[]>([])
  const [open, setOpen] = useState<string | null>(null)
  const [comparing, setComparing] = useState(false)
  const [picked, setPicked] = useState<string[]>([])
  const [pose, setPose] = useState<PhotoPose | 'all'>('all')

  const shown = useMemo(() => (photos ?? []).filter((p) => pose === 'all' || p.pose === pose), [photos, pose])
  const weeks = useMemo(() => {
    const map = new Map<string, ProgressPhoto[]>()
    for (const p of shown) {
      const wk = dayKey(startOfWeek(parseDay(p.date), { weekStartsOn: 1 }))
      ;(map.get(wk) ?? map.set(wk, []).get(wk)!).push(p)
    }
    return [...map.entries()]
  }, [shown])

  if (!photos) return null
  const pending = photos.filter((p) => !p.uploaded).length
  const byId = new Map(photos.map((p) => [p.id, p]))

  const togglePick = (id: string) =>
    setPicked((list) => (list.includes(id) ? list.filter((x) => x !== id) : [...list.slice(-1), id]))

  return (
    <>
      <PageHeader
        title="Photos"
        subtitle="Private progress pictures, organised by week"
        action={
          <Button variant="primary" onClick={() => fileRef.current?.click()}>
            <Camera /> Add
          </Button>
        }
      />
      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        aria-label="Choose progress photos"
        onChange={(e) => {
          const list = [...(e.target.files ?? [])]
          e.target.value = ''
          if (list.length) setFiles(list)
        }}
      />

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-line bg-card px-3.5 py-3 text-xs leading-relaxed text-text-2">
        <Lock className="mt-0.5 size-4 shrink-0 text-accent-ink" />
        <p>
          Only you can see these. Ascend never analyses, scores or shares your photos, and location data is removed when
          you add them.{' '}
          {!configured || !session ? (
            <b className="text-text">They're stored on this device only. Sign in under Profile to back them up to your private cloud storage.</b>
          ) : pending ? (
            <b className="text-text">
              {pending} photo{pending === 1 ? '' : 's'} waiting to back up.
            </b>
          ) : (
            photos.length > 0 && <b className="text-text">All backed up to your private cloud storage.</b>
          )}
        </p>
      </div>

      {photos.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <Camera className="mx-auto mb-2 size-6 text-accent-ink" />
          <h2 className="font-display font-bold">No progress photos yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-2">
            Taking one a week in the same spot and light makes comparisons easy. Completely optional.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => fileRef.current?.click()}>
            <Camera /> Add photos
          </Button>
        </div>
      ) : (
        <>
          <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
            <div className="sm:w-80">
              <Segmented label="Pose" value={pose} onChange={setPose} options={[{ value: 'all', label: 'All' }, ...POSES]} />
            </div>
            <Button
              className="sm:ml-auto"
              variant={comparing ? 'primary' : 'secondary'}
              onClick={() => {
                setComparing((v) => !v)
                setPicked([])
              }}
              disabled={photos.length < 2}
            >
              {comparing ? <X /> : <Columns2 />} {comparing ? 'Cancel compare' : 'Compare'}
            </Button>
          </div>
          {comparing && (
            <p role="status" className="mb-3 text-sm text-text-2">
              Tap two photos to compare them side by side ({picked.length}/2 picked).
            </p>
          )}

          <div className="flex flex-col gap-5">
            {weeks.map(([wk, list]) => (
              <section key={wk}>
                <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-2">Week of {format(parseDay(wk), 'MMM d, yyyy')}</h2>
                <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                  {list.map((p) => (
                    <Thumb
                      key={p.id}
                      photo={p}
                      selected={picked.includes(p.id)}
                      onClick={() => (comparing ? togglePick(p.id) : setOpen(p.id))}
                    />
                  ))}
                </div>
              </section>
            ))}
            {shown.length === 0 && <Note>No {pose} photos yet.</Note>}
          </div>
        </>
      )}

      <AddPhotosSheet
        files={files}
        onClose={() => setFiles([])}
        onAdded={() => {
          setFiles([])
          if (session) sync()
        }}
      />
      {open && byId.get(open) && <PhotoViewer photo={byId.get(open)!} onClose={() => setOpen(null)} />}
      {comparing && picked.length === 2 && byId.get(picked[0]) && byId.get(picked[1]) && (
        <CompareSheet
          photos={[byId.get(picked[0])!, byId.get(picked[1])!].sort((a, b) => a.date.localeCompare(b.date) || a.createdAt - b.createdAt) as [ProgressPhoto, ProgressPhoto]}
          onClose={() => setPicked([])}
        />
      )}
    </>
  )
}

function PhotoImg({ photo, kind, className }: { photo: ProgressPhoto; kind: 'thumb' | 'full'; className?: string }) {
  const { url, state } = usePhotoSrc(photo, kind)
  if (url) return <img src={url} alt={`${poseLabel(photo.pose)} progress photo, ${format(parseDay(photo.date), 'MMM d, yyyy')}`} className={className} draggable={false} />
  return (
    <div className={cx('flex flex-col items-center justify-center gap-1 bg-bg-2 p-2 text-center text-[11px] text-text-2', className)}>
      {state === 'loading' ? (
        <Loader2 className="size-5 animate-spin" />
      ) : state === 'signin' ? (
        <>
          <Lock className="size-5" /> Sign in to view
        </>
      ) : state === 'waiting' ? (
        <>
          <CloudUpload className="size-5" /> Uploading from another device
        </>
      ) : (
        <>
          <ImageOff className="size-5" /> Couldn't load
        </>
      )}
    </div>
  )
}

const poseLabel = (p: PhotoPose) => POSES.find((x) => x.value === p)?.label ?? p

function Thumb({ photo, selected, onClick }: { photo: ProgressPhoto; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      aria-label={`${poseLabel(photo.pose)} photo, ${format(parseDay(photo.date), 'MMM d')}`}
      className={cx(
        'group relative aspect-[3/4] overflow-hidden rounded-lg border-2 bg-bg-2 transition-colors',
        selected ? 'border-accent' : 'border-transparent hover:border-line',
      )}
    >
      <PhotoImg photo={photo} kind="thumb" className="size-full object-cover" />
      <span className="absolute inset-x-0 bottom-0 flex items-center gap-1 bg-gradient-to-t from-black/70 to-transparent px-1.5 pb-1 pt-4 text-left text-[10px] font-semibold text-white">
        {format(parseDay(photo.date), 'MMM d')} · {poseLabel(photo.pose)}
        {!photo.uploaded && <CloudOff className="ml-auto size-3 opacity-80" aria-label="Not backed up yet" />}
      </span>
    </button>
  )
}

function AddPhotosSheet({ files, onClose, onAdded }: { files: File[]; onClose: () => void; onAdded: () => void }) {
  const [date, setDate] = useState(dayKey())
  const [pose, setPose] = useState<PhotoPose>('front')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const previews = useMemo(() => files.map((f) => URL.createObjectURL(f)), [files])

  if (!files.length) return null
  const close = () => {
    previews.forEach((u) => URL.revokeObjectURL(u))
    setError(null)
    setNote('')
    setDate(dayKey())
    onClose()
  }

  return (
    <Sheet
      open
      onClose={close}
      title={files.length === 1 ? 'Add progress photo' : `Add ${files.length} progress photos`}
      footer={
        <Button
          variant="primary"
          className="w-full"
          disabled={busy}
          onClick={async () => {
            setBusy(true)
            setError(null)
            try {
              for (const f of files) await addPhoto(f, date, pose, note.trim())
              previews.forEach((u) => URL.revokeObjectURL(u))
              setNote('')
              setDate(dayKey())
              onAdded()
            } catch (e) {
              setError(e instanceof Error ? e.message : 'Could not add that photo.')
            } finally {
              setBusy(false)
            }
          }}
        >
          {busy ? <Loader2 className="animate-spin" /> : <Camera />} Save {files.length === 1 ? 'photo' : 'photos'}
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <div className="flex gap-2 overflow-x-auto">
          {previews.map((u, i) => (
            <img key={u} src={u} alt={`Selected photo ${i + 1}`} className="h-32 shrink-0 rounded-lg object-cover" />
          ))}
        </div>
        <Field label="Date taken">{(id) => <Input id={id} type="date" value={date} max={dayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
        <Field label="Pose">{() => <Segmented label="Pose" value={pose} onChange={setPose} options={POSES} />}</Field>
        <Field label="Note">{(id) => <Input id={id} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Optional" />}</Field>
        {error && (
          <p role="alert" className="text-sm text-accent-ink">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}

function PhotoViewer({ photo, onClose }: { photo: ProgressPhoto; onClose: () => void }) {
  const [note, setNote] = useState(photo.note)
  const [date, setDate] = useState(photo.date)
  const [pose, setPose] = useState(photo.pose)
  const dirty = note.trim() !== photo.note || date !== photo.date || pose !== photo.pose

  return (
    <Sheet
      open
      onClose={onClose}
      title={`${poseLabel(photo.pose)} · ${format(parseDay(photo.date), 'EEE, MMM d yyyy')}`}
      footer={
        <div className="flex gap-2">
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm('Delete this photo? It is removed from this device and your cloud storage.')) return
              await deletePhoto(photo)
              onClose()
            }}
          >
            <Trash2 /> Delete
          </Button>
          <IconButton
            label="Save to device"
            onClick={async () => {
              const b = await photoBlob(photo)
              if (b) downloadBlob(b, `ascend-progress-${photo.date}-${photo.pose}.jpg`)
            }}
          >
            <Download />
          </IconButton>
          <Button
            variant="primary"
            className="ml-auto"
            disabled={!dirty}
            onClick={async () => {
              await save<ProgressPhoto>('photos', { ...photo, note: note.trim(), date, pose })
              onClose()
            }}
          >
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <PhotoImg photo={photo} kind="full" className="max-h-[55dvh] w-full rounded-lg object-contain" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Date">{(id) => <Input id={id} type="date" value={date} max={dayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
          <Field label="Pose">
            {(id) => (
              <select id={id} value={pose} onChange={(e) => setPose(e.target.value as PhotoPose)} className="h-10 rounded-lg border border-line bg-bg-2 px-3 text-sm">
                {POSES.map((p) => (
                  <option key={p.value} value={p.value}>
                    {p.label}
                  </option>
                ))}
              </select>
            )}
          </Field>
        </div>
        <Field label="Note">{(id) => <TextArea id={id} value={note} onChange={(e) => setNote(e.target.value)} className="min-h-16" placeholder="Optional" />}</Field>
        <p className="text-xs text-text-2">{photo.uploaded ? 'Backed up to your private cloud storage.' : 'Stored on this device. It backs up when you are signed in and online.'}</p>
      </div>
    </Sheet>
  )
}

function CompareSheet({ photos, onClose }: { photos: [ProgressPhoto, ProgressPhoto]; onClose: () => void }) {
  const [a, b] = photos
  const days = Math.round((parseDay(b.date).getTime() - parseDay(a.date).getTime()) / 86400000)
  return (
    <Sheet open onClose={onClose} title="Compare">
      <div className="grid grid-cols-2 gap-2">
        {[a, b].map((p) => (
          <figure key={p.id} className="flex flex-col gap-1.5">
            <PhotoImg photo={p} kind="full" className="aspect-[3/4] w-full rounded-lg bg-bg object-contain" />
            <figcaption className="text-center text-xs">
              <b>{format(parseDay(p.date), 'MMM d, yyyy')}</b>
              <span className="text-text-2"> · {poseLabel(p.pose)}</span>
              {p.note && <span className="block text-text-2">{p.note}</span>}
            </figcaption>
          </figure>
        ))}
      </div>
      <p className="mt-3 text-center text-sm text-text-2">{days === 0 ? 'Same day' : `${days} day${days === 1 ? '' : 's'} apart`}</p>
    </Sheet>
  )
}
