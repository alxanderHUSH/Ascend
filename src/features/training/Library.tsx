import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowLeft, ExternalLink, Pencil, Plus, Search, Star, Trash2 } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, CardHeader, cx, IconButton, Input, Note, PageHeader, Segmented } from '../../components/ui'
import { EQUIPMENT, EXERCISE_TYPES, MUSCLE_GROUPS } from '../../data/exercises'
import { remove } from '../../lib/db'
import { parseDay } from '../../lib/dates'
import { updateSettings, useSettings } from '../../lib/settings'
import { bestsOf, doneSets, formatWeight, kgToDisplay, sessionsFor, strengthHistory, useExercises } from '../../lib/training'
import type { Equipment, ExerciseType, MuscleGroup } from '../../lib/types'
import { CustomExerciseSheet } from './CustomExerciseSheet'
import { StrengthProgress } from './StrengthProgress'

export async function toggleFavorite(id: string, favs: string[]) {
  await updateSettings({ favoriteExercises: favs.includes(id) ? favs.filter((x) => x !== id) : [...favs, id] })
}

export function LibraryPage() {
  const ex = useExercises()
  const settings = useSettings()
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null)
  const [type, setType] = useState<ExerciseType | 'All'>('All')
  const [equipment, setEquipment] = useState<Equipment | ''>('')
  const [favOnly, setFavOnly] = useState(false)
  const [creating, setCreating] = useState(false)

  const favs = useMemo(() => settings?.favoriteExercises ?? [], [settings?.favoriteExercises])
  const filtered = useMemo(() => {
    if (!ex) return []
    const term = q.trim().toLowerCase()
    return ex.all.filter(
      (e) =>
        (!term || e.name.toLowerCase().includes(term)) &&
        (!muscle || e.muscles.includes(muscle)) &&
        (type === 'All' || e.type === type) &&
        (!equipment || e.equipment === equipment) &&
        (!favOnly || favs.includes(e.id)),
    )
  }, [ex, q, muscle, type, equipment, favOnly, favs])

  // Group by primary muscle in the standard order.
  const groups = useMemo(() => {
    const m = new Map<string, typeof filtered>()
    for (const g of MUSCLE_GROUPS) m.set(g, [])
    for (const e of filtered) m.get(e.muscles[0] ?? 'Full body')?.push(e)
    return [...m.entries()].filter(([, list]) => list.length)
  }, [filtered])

  if (!ex || !settings) return null

  return (
    <>
      <PageHeader
        title="Exercise library"
        subtitle={`${ex.all.length} exercises · ${favs.length} favourite${favs.length === 1 ? '' : 's'}`}
        action={
          <Button variant="primary" onClick={() => setCreating(true)}>
            <Plus /> Custom
          </Button>
        }
      />
      <div className="mb-4 flex flex-col gap-2">
        <div className="flex gap-2">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-2" />
            <Input aria-label="Search exercises" placeholder="Search" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
          </div>
          <select
            aria-label="Equipment"
            value={equipment}
            onChange={(e) => setEquipment(e.target.value as Equipment | '')}
            className="h-10 rounded-lg border border-line bg-bg-2 px-2 text-sm"
          >
            <option value="">All equipment</option>
            {EQUIPMENT.map((q) => (
              <option key={q}>{q}</option>
            ))}
          </select>
          <IconButton
            label={favOnly ? 'Show all exercises' : 'Show favourites only'}
            aria-pressed={favOnly}
            onClick={() => setFavOnly((v) => !v)}
            className={cx('h-10 w-10 border border-line', favOnly && 'border-accent text-accent-ink')}
          >
            <Star className={cx(favOnly && 'fill-accent')} />
          </IconButton>
        </div>
        <Segmented label="Exercise type" value={type} onChange={setType} options={[{ value: 'All', label: 'All' }, ...EXERCISE_TYPES.map((t) => ({ value: t, label: t }))]} />
        <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 sm:mx-0 sm:flex-wrap sm:px-0">
          {MUSCLE_GROUPS.map((m) => (
            <button
              key={m}
              type="button"
              aria-pressed={muscle === m}
              onClick={() => setMuscle(muscle === m ? null : m)}
              className={cx(
                'shrink-0 rounded-full border px-3 py-1 text-xs font-semibold',
                muscle === m ? 'border-accent bg-accent text-on-accent' : 'border-line text-text-2 hover:text-text',
              )}
            >
              {m}
            </button>
          ))}
        </div>
      </div>

      {groups.length === 0 ? (
        <Note>No exercises match these filters.</Note>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {groups.map(([group, list]) => (
            <Card key={group} className="!p-0">
              <h2 className="border-b border-line px-4 py-2.5 font-display text-sm font-bold">
                {group} <span className="font-sans font-normal text-text-2">· {list.length}</span>
              </h2>
              <ul className="divide-y divide-line">
                {list.map((e) => (
                  <li key={e.id} className="flex items-center">
                    <Link to={`/training/exercise/${e.id}`} className="min-w-0 flex-1 px-4 py-2.5 hover:bg-card-hover">
                      <span className="block truncate text-sm font-semibold">{e.name}</span>
                      <span className="block truncate text-xs text-text-2">
                        {e.equipment} · {e.type}
                        {e.custom ? ' · Custom' : ''}
                      </span>
                    </Link>
                    <IconButton label={favs.includes(e.id) ? `Unfavourite ${e.name}` : `Favourite ${e.name}`} className="mr-2" onClick={() => toggleFavorite(e.id, favs)}>
                      <Star className={cx(favs.includes(e.id) && 'fill-accent text-accent-ink')} />
                    </IconButton>
                  </li>
                ))}
              </ul>
            </Card>
          ))}
        </div>
      )}
      <CustomExerciseSheet open={creating} onClose={() => setCreating(false)} />
    </>
  )
}

export function ExerciseDetail() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const ex = useExercises()
  const settings = useSettings()
  const history = useLiveQuery(strengthHistory, [])
  const [editing, setEditing] = useState(false)
  const e = ex?.byId.get(id)
  if (!ex || !settings || !history) return null
  if (!e)
    return (
      <div className="py-16 text-center">
        <p className="text-text-2">Exercise not found.</p>
        <Link to="/training/library" className="mt-2 inline-block font-semibold text-accent-ink">
          Back to library
        </Link>
      </div>
    )

  const unit = settings.units.weight
  const favs = settings.favoriteExercises
  const sessions = sessionsFor(history, id)
  const b = bestsOf(sessions.map((s) => s.entry))

  return (
    <div className="mx-auto max-w-3xl">
      <button type="button" onClick={() => navigate(-1)} className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-text-2 hover:text-text">
        <ArrowLeft className="size-4" /> Back
      </button>
      <div className="mb-4 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">
            {e.type} · {e.equipment}
            {e.custom ? ' · Custom' : ''}
          </p>
          <h1 className="font-display text-2xl font-extrabold tracking-tight sm:text-3xl">{e.name}</h1>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {e.muscles.map((m, i) => (
              <span key={m} className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', i === 0 ? 'bg-accent text-on-accent' : 'bg-bg-2 text-text-2 border border-line')}>
                {m}
              </span>
            ))}
          </div>
        </div>
        <IconButton label={favs.includes(e.id) ? 'Unfavourite' : 'Favourite'} onClick={() => toggleFavorite(e.id, favs)}>
          <Star className={cx(favs.includes(e.id) && 'fill-accent text-accent-ink')} />
        </IconButton>
        {e.custom && (
          <>
            <IconButton label="Edit exercise" onClick={() => setEditing(true)}>
              <Pencil />
            </IconButton>
            <IconButton
              label="Delete exercise"
              onClick={async () => {
                if (!confirm(`Delete "${e.name}"? Logged sets stay in your workouts but show as a deleted exercise.`)) return
                await remove('exercises', e.id)
                navigate('/training/library')
              }}
            >
              <Trash2 />
            </IconButton>
          </>
        )}
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card>
          <CardHeader title="How to do it" />
          {e.instructions ? <p className="text-sm leading-relaxed text-text-2">{e.instructions}</p> : <Note>No instructions added.</Note>}
          {e.videoUrl && (
            <a href={e.videoUrl} target="_blank" rel="noopener noreferrer" className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-accent-ink">
              Watch demonstration <ExternalLink className="size-3.5" />
            </a>
          )}
        </Card>
        <Card>
          <CardHeader title="Your bests" meta={`${sessions.length} session${sessions.length === 1 ? '' : 's'}`} />
          {sessions.length ? (
            <div className="grid grid-cols-2 gap-3">
              <Best label="Heaviest set" value={b.weight != null ? formatWeight(b.weight, unit) : '–'} />
              <Best label="Est. 1RM" value={b.e1rm != null ? formatWeight(b.e1rm, unit) : '–'} />
              <Best label="Most reps" value={b.reps != null ? String(b.reps) : '–'} />
              <Best label="Best session volume" value={b.volume ? formatWeight(b.volume, unit) : '–'} />
            </div>
          ) : (
            <Note>Not logged yet. Add it to a workout to start tracking.</Note>
          )}
        </Card>
      </div>

      {sessions.length > 0 && (
        <>
          <div className="mt-4">
            <StrengthProgress exerciseId={e.id} />
          </div>
          <Card className="mt-4">
            <CardHeader title="History" />
            <ul className="divide-y divide-line">
              {[...sessions].reverse().slice(0, 20).map((s) => (
                <li key={s.workoutId + s.entry.id}>
                  <Link to={`/training/workout/${s.workoutId}`} className="flex flex-col gap-0.5 py-2.5 hover:text-accent-ink sm:flex-row sm:items-center sm:gap-3">
                    <span className="w-24 shrink-0 text-xs text-text-2">{format(parseDay(s.date), 'EEE, MMM d')}</span>
                    <span className="text-sm tabular">
                      {doneSets(s.entry)
                        .map((x) => `${x.weightKg == null ? 'BW' : kgToDisplay(x.weightKg, unit)}×${x.reps ?? '–'}`)
                        .join('  ·  ')}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>
        </>
      )}
      <CustomExerciseSheet open={editing} onClose={() => setEditing(false)} existing={e.custom ? e : undefined} />
    </div>
  )
}

function Best({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-bg-2 px-3 py-2">
      <div className="text-[11px] text-text-2">{label}</div>
      <div className="font-display tabular text-lg font-bold">{value}</div>
    </div>
  )
}

