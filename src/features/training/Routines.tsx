import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowLeft, ArrowUp, Dumbbell, Pencil, Play, Plus, Trash2 } from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, cx, Field, IconButton, Input, Note, PageHeader } from '../../components/ui'
import { db, remove, save, uid } from '../../lib/db'
import { startWorkout, UNKNOWN_EXERCISE, useActiveWorkout, useExercises } from '../../lib/training'
import type { Routine, RoutineExercise } from '../../lib/types'
import { ExercisePicker } from './ExercisePicker'

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
const DAY_ORDER = [1, 2, 3, 4, 5, 6, 0]

export function RoutinesPage() {
  const routines = useLiveQuery(async () => (await db.routines.orderBy('order').toArray()).filter((r) => !r.archived), [])
  const ex = useExercises()
  const active = useActiveWorkout()
  const navigate = useNavigate()
  if (!routines || !ex) return null

  return (
    <>
      <PageHeader
        title="Routines"
        subtitle="Your splits and saved workouts, organised by training day"
        action={
          <Link to="/training/routines/new">
            <Button variant="primary">
              <Plus /> New routine
            </Button>
          </Link>
        }
      />
      {routines.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center">
          <Dumbbell className="mx-auto mb-2 size-6 text-accent-ink" />
          <p className="font-display font-bold">No routines yet</p>
          <Note>Create one for each training day of your split, e.g. Push, Pull, Legs or Upper / Lower.</Note>
        </div>
      ) : (
        <div className="grid gap-3 md:grid-cols-2">
          {routines.map((r, i) => {
            const muscles = [...new Set(r.exercises.flatMap((e) => (ex.byId.get(e.exerciseId)?.muscles ?? []).slice(0, 1)))]
            return (
              <Card key={r.id} className="flex flex-col">
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1">
                    {r.focus && <p className="text-xs font-bold uppercase tracking-wider text-accent-ink">{r.focus}</p>}
                    <h2 className="font-display text-lg font-bold">{r.name}</h2>
                  </div>
                  <IconButton
                    label="Move up"
                    disabled={i === 0}
                    className="disabled:opacity-30"
                    onClick={async () => {
                      const prev = routines[i - 1]
                      await save<Routine>('routines', { ...r, order: prev.order })
                      await save<Routine>('routines', { ...prev, order: r.order })
                    }}
                  >
                    <ArrowUp />
                  </IconButton>
                  <Link to={`/training/routines/${r.id}`} aria-label={`Edit ${r.name}`} className="inline-flex size-9 items-center justify-center rounded-lg text-text-2 hover:bg-bg-2 hover:text-text">
                    <Pencil className="size-[18px]" />
                  </Link>
                </div>
                <div className="mt-2 flex flex-wrap gap-1">
                  {DAY_ORDER.map((d) => (
                    <span
                      key={d}
                      className={cx('rounded px-1.5 py-0.5 text-[10px] font-bold uppercase', r.days.includes(d) ? 'bg-accent text-on-accent' : 'bg-track text-text-2')}
                    >
                      {DAYS[d]}
                    </span>
                  ))}
                </div>
                <p className="mt-3 line-clamp-2 text-sm text-text-2">
                  {r.exercises.map((e) => (ex.byId.get(e.exerciseId) ?? UNKNOWN_EXERCISE(e.exerciseId)).name).join(' · ') || 'No exercises yet'}
                </p>
                {muscles.length > 0 && <p className="mt-1 text-xs text-text-2">Targets: {muscles.join(', ')}</p>}
                <div className="mt-auto pt-4">
                  <Button
                    size="sm"
                    variant="primary"
                    disabled={!!active || !r.exercises.length}
                    onClick={async () => navigate(`/training/workout/${await startWorkout(r)}`)}
                  >
                    <Play /> Start
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}

export function RoutineEditor() {
  const { id = 'new' } = useParams()
  const navigate = useNavigate()
  const ex = useExercises()
  const existing = useLiveQuery(async () => (id === 'new' ? null : ((await db.routines.get(id)) ?? null)), [id])
  const [draft, setDraft] = useState<Routine | null>(null)
  const [picking, setPicking] = useState(false)

  useEffect(() => {
    if (draft || existing === undefined) return
    setDraft(
      existing ?? {
        id: uid(),
        createdAt: 0,
        updatedAt: 0,
        name: '',
        focus: '',
        days: [],
        exercises: [],
        order: Date.now(),
        archived: false,
      },
    )
  }, [existing, draft])

  if (!draft || !ex) return null
  const set = (patch: Partial<Routine>) => setDraft({ ...draft, ...patch })
  const setEx = (rid: string, patch: Partial<RoutineExercise>) =>
    set({ exercises: draft.exercises.map((e) => (e.id === rid ? { ...e, ...patch } : e)) })
  const move = (i: number, dir: -1 | 1) => {
    const arr = [...draft.exercises]
    ;[arr[i], arr[i + dir]] = [arr[i + dir], arr[i]]
    set({ exercises: arr })
  }

  return (
    <div className="mx-auto max-w-2xl">
      <Link to="/training/routines" className="mb-4 inline-flex items-center gap-1 text-sm font-semibold text-text-2 hover:text-text">
        <ArrowLeft className="size-4" /> Routines
      </Link>
      <h1 className="mb-4 font-display text-2xl font-extrabold">{existing ? 'Edit routine' : 'New routine'}</h1>
      <Card className="mb-4 flex flex-col gap-4">
        <Field label="Name">{(fid) => <Input id={fid} value={draft.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Upper A" autoFocus={!existing} />}</Field>
        <Field label="Training day / focus" hint="Optional label such as Push, Pull, Legs, Upper or Full body">
          {(fid) => <Input id={fid} value={draft.focus} onChange={(e) => set({ focus: e.target.value })} />}
        </Field>
        <div>
          <p className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-text-2">Planned days</p>
          <div className="flex flex-wrap gap-1.5">
            {DAY_ORDER.map((d) => {
              const on = draft.days.includes(d)
              return (
                <button
                  key={d}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set({ days: on ? draft.days.filter((x) => x !== d) : [...draft.days, d] })}
                  className={cx('h-9 w-12 rounded-lg text-xs font-bold', on ? 'bg-accent text-on-accent' : 'bg-bg-2 text-text-2 border border-line')}
                >
                  {DAYS[d]}
                </button>
              )
            })}
          </div>
        </div>
      </Card>

      <h2 className="mb-2 font-display text-base font-bold">Exercises</h2>
      <div className="flex flex-col gap-2">
        {draft.exercises.map((re, i) => (
          <div key={re.id} className="flex items-center gap-2 rounded-xl border border-line bg-card px-3 py-2.5">
            <span className="w-5 text-center font-display text-sm font-bold text-text-2">{i + 1}</span>
            <span className="min-w-0 flex-1 truncate text-sm font-semibold">{(ex.byId.get(re.exerciseId) ?? UNKNOWN_EXERCISE(re.exerciseId)).name}</span>
            <label className="flex items-center gap-1 text-xs text-text-2">
              <input
                aria-label="Sets"
                type="number"
                min="1"
                max="20"
                inputMode="numeric"
                value={re.sets}
                onChange={(e) => setEx(re.id, { sets: Math.max(1, Math.min(20, parseInt(e.target.value) || 1)) })}
                className="h-8 w-12 rounded-md border border-line bg-bg-2 text-center text-sm text-text"
              />
              ×
              <input
                aria-label="Target reps"
                value={re.reps}
                placeholder="reps"
                onChange={(e) => setEx(re.id, { reps: e.target.value.slice(0, 12) })}
                className="h-8 w-16 rounded-md border border-line bg-bg-2 text-center text-sm text-text"
              />
            </label>
            <IconButton label="Move up" disabled={i === 0} className="hidden disabled:opacity-30 sm:inline-flex" onClick={() => move(i, -1)}>
              <ArrowUp />
            </IconButton>
            <IconButton label="Move down" disabled={i === draft.exercises.length - 1} className="disabled:opacity-30" onClick={() => move(i, 1)}>
              <ArrowDown />
            </IconButton>
            <IconButton label="Remove exercise" onClick={() => set({ exercises: draft.exercises.filter((e) => e.id !== re.id) })}>
              <Trash2 />
            </IconButton>
          </div>
        ))}
        <Button onClick={() => setPicking(true)}>
          <Plus /> Add exercises
        </Button>
      </div>

      <div className="mt-6 flex flex-wrap gap-2">
        {existing && (
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm(`Delete the routine "${existing.name}"? Past workouts are kept.`)) return
              await remove('routines', existing.id)
              navigate('/training/routines')
            }}
          >
            <Trash2 /> Delete
          </Button>
        )}
        <Button variant="ghost" className="ml-auto" onClick={() => navigate('/training/routines')}>
          Cancel
        </Button>
        <Button
          variant="primary"
          disabled={!draft.name.trim()}
          onClick={async () => {
            await save<Routine>('routines', { ...draft, name: draft.name.trim(), focus: draft.focus.trim(), createdAt: draft.createdAt || undefined })
            navigate('/training/routines')
          }}
        >
          Save routine
        </Button>
      </div>

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(ids) => set({ exercises: [...draft.exercises, ...ids.map((eid) => ({ id: uid(), exerciseId: eid, sets: 3, reps: '8-12' }))] })}
      />
    </div>
  )
}
