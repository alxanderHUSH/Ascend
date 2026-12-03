import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ArrowDown, ArrowLeft, ArrowUp, Check, Clock, MoreHorizontal, Plus, Trash2, Trophy, X } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Button, Card, cx, IconButton, Note, TextArea } from '../../components/ui'
import { db, remove } from '../../lib/db'
import { parseDay } from '../../lib/dates'
import { useSettings } from '../../lib/settings'
import {
  displayToKg,
  doneSets,
  finishWorkout,
  formatDuration,
  formatWeight,
  kgToDisplay,
  mutateWorkout,
  newSet,
  newWorkoutExercise,
  prsIn,
  strengthHistory,
  UNKNOWN_EXERCISE,
  useExercises,
  useLastPerformance,
  volumeKg,
  type ExerciseSession,
} from '../../lib/training'
import type { SetEntry, Settings, Workout, WorkoutExercise } from '../../lib/types'
import { ExercisePicker } from './ExercisePicker'

export function WorkoutEditor() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const settings = useSettings()
  const w = useLiveQuery(async () => (await db.workouts.get(id)) ?? null, [id])
  const ex = useExercises()
  const [picking, setPicking] = useState(false)
  const exerciseIds = useMemo(() => (w?.exercises ?? []).map((e) => e.exerciseId), [w?.exercises])
  const last = useLastPerformance(exerciseIds, w ?? undefined)
  const prs = useLiveQuery(async () => (w && w.status !== 'active' ? prsIn(w, await strengthHistory()) : []), [w])

  if (w === undefined || !ex || !settings) return null
  if (w === null || w.kind !== 'strength') return <MissingWorkout />

  const active = w.status === 'active'
  const unit = settings.units.weight
  const mutate = (fn: (w: Workout) => Workout) => mutateWorkout(w.id, fn)
  const mutateEx = (weId: string, fn: (we: WorkoutExercise) => WorkoutExercise) =>
    mutate((x) => ({ ...x, exercises: (x.exercises ?? []).map((e) => (e.id === weId ? fn(e) : e)) }))

  const list = w.exercises ?? []
  const totalSets = list.reduce((s, e) => s + doneSets(e).length, 0)
  const totalVolume = list.reduce((s, e) => s + volumeKg(e), 0)

  return (
    <div className="mx-auto max-w-3xl">
      <h1 className="sr-only">Workout</h1>
      <div className="mb-4 flex items-center gap-2">
        <Link to="/training" className="inline-flex items-center gap-1 text-sm font-semibold text-text-2 hover:text-text">
          <ArrowLeft className="size-4" /> Training
        </Link>
        {active && <ElapsedPill since={w.startedAt} />}
      </div>

      <Card className="mb-4">
        <input
          aria-label="Workout name"
          defaultValue={w.name}
          key={w.id + w.name}
          onBlur={(e) => e.target.value.trim() && e.target.value.trim() !== w.name && mutate((x) => ({ ...x, name: e.target.value.trim() }))}
          className="w-full bg-transparent font-display text-2xl font-extrabold tracking-tight focus:outline-none"
        />
        <div className="mt-3 flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-2">
            Date
            <input
              type="date"
              value={w.date}
              max={format(new Date(), 'yyyy-MM-dd')}
              onChange={(e) => e.target.value && mutate((x) => ({ ...x, date: e.target.value }))}
              className="h-9 rounded-lg border border-line bg-bg-2 px-2 text-sm font-normal normal-case tracking-normal text-text"
            />
          </label>
          {!active && (
            <label className="flex flex-col gap-1 text-xs font-semibold uppercase tracking-wide text-text-2">
              Duration (min)
              <DurationInput value={w.durationMin} onCommit={(v) => mutate((x) => ({ ...x, durationMin: v }))} />
            </label>
          )}
          <div className="ml-auto flex gap-4 text-right">
            <Mini label="Sets" value={String(totalSets)} />
            <Mini label="Volume" value={totalVolume ? formatWeight(totalVolume, unit) : '–'} />
            {!active && <Mini label="Time" value={formatDuration(w.durationMin)} />}
          </div>
        </div>
      </Card>

      {!active && prs && prs.length > 0 && (
        <Card className="mb-4 border-accent/40">
          <div className="flex items-start gap-3">
            <Trophy className="mt-0.5 size-5 shrink-0 text-accent-ink" />
            <div>
              <p className="font-display font-bold">
                {prs.length} personal record{prs.length > 1 ? 's' : ''} in this session
              </p>
              <ul className="mt-1 text-sm text-text-2">
                {prs.map((p) => (
                  <li key={p.exerciseId + p.kind}>
                    {(ex.byId.get(p.exerciseId) ?? UNKNOWN_EXERCISE(p.exerciseId)).name}:{' '}
                    {p.kind === 'weight' ? `heaviest set, ${formatWeight(p.value, unit)}` : p.kind === 'e1rm' ? `best estimated 1RM, ${formatWeight(p.value, unit)}` : `most reps, ${p.value}`}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </Card>
      )}

      <div className="flex flex-col gap-3">
        {list.map((we, i) => (
          <ExerciseBlock
            key={we.id}
            we={we}
            index={i}
            count={list.length}
            name={(ex.byId.get(we.exerciseId) ?? UNKNOWN_EXERCISE(we.exerciseId)).name}
            last={last?.[we.exerciseId]}
            settings={settings}
            onChange={(fn) => mutateEx(we.id, fn)}
            onMove={(dir) =>
              mutate((x) => {
                const arr = [...(x.exercises ?? [])]
                const j = arr.findIndex((e) => e.id === we.id)
                if (arr[j + dir]) [arr[j], arr[j + dir]] = [arr[j + dir], arr[j]]
                return { ...x, exercises: arr }
              })
            }
            onRemove={() => mutate((x) => ({ ...x, exercises: (x.exercises ?? []).filter((e) => e.id !== we.id) }))}
          />
        ))}
        {!list.length && (
          <div className="rounded-xl border border-dashed border-line p-6 text-center">
            <Note>No exercises yet. Add the first one to start logging sets.</Note>
          </div>
        )}
        <Button onClick={() => setPicking(true)} className="h-11">
          <Plus /> Add exercise
        </Button>
      </div>

      <Card className="mt-4">
        <label className="mb-2 block text-xs font-semibold uppercase tracking-wide text-text-2" htmlFor="wnotes">
          Workout notes
        </label>
        <TextArea
          id="wnotes"
          key={w.id}
          defaultValue={w.notes}
          placeholder="How did it feel? Anything to remember next time?"
          onBlur={(e) => e.target.value !== w.notes && mutate((x) => ({ ...x, notes: e.target.value }))}
        />
      </Card>

      <div className="mt-5 flex flex-wrap gap-2">
        {active ? (
          <>
            <Button
              variant="danger"
              onClick={async () => {
                if (!confirm('Discard this workout? Nothing from it will be saved.')) return
                await remove('workouts', w.id)
                navigate('/training')
              }}
            >
              Discard
            </Button>
            <Button
              variant="primary"
              className="ml-auto h-11 px-6"
              disabled={!totalSets}
              title={totalSets ? undefined : 'Tick off at least one set first'}
              onClick={() => finishWorkout(w)}
            >
              <Check /> Finish workout
            </Button>
          </>
        ) : (
          <Button
            variant="danger"
            onClick={async () => {
              if (!confirm('Delete this workout from your history?')) return
              await remove('workouts', w.id)
              navigate('/training/history')
            }}
          >
            <Trash2 /> Delete workout
          </Button>
        )}
      </div>

      <ExercisePicker
        open={picking}
        onClose={() => setPicking(false)}
        onPick={(ids) => mutate((x) => ({ ...x, exercises: [...(x.exercises ?? []), ...ids.map((eid) => newWorkoutExercise(eid))] }))}
      />
    </div>
  )
}

function MissingWorkout() {
  return (
    <div className="mx-auto max-w-md py-16 text-center">
      <p className="text-text-2">This workout doesn't exist anymore.</p>
      <Link to="/training" className="mt-3 inline-block font-semibold text-accent-ink">
        Back to Training
      </Link>
    </div>
  )
}

function Mini({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="text-[11px] text-text-2">{label}</div>
      <div className="font-display tabular text-base font-bold">{value}</div>
    </div>
  )
}

function ElapsedPill({ since }: { since: number | null }) {
  const [now, setNow] = useState(Date.now())
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000)
    return () => clearInterval(t)
  }, [])
  if (!since) return null
  const s = Math.max(0, Math.floor((now - since) / 1000))
  const hh = Math.floor(s / 3600)
  const mm = Math.floor((s % 3600) / 60)
  const ss = s % 60
  return (
    <span className="ml-auto inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-bold text-accent-ink tabular">
      <Clock className="size-3.5" />
      {hh ? `${hh}:` : ''}
      {String(mm).padStart(hh ? 2 : 1, '0')}:{String(ss).padStart(2, '0')}
    </span>
  )
}

function DurationInput({ value, onCommit }: { value: number | null; onCommit: (v: number | null) => void }) {
  const [v, setV] = useState(value == null ? '' : String(value))
  useEffect(() => setV(value == null ? '' : String(value)), [value])
  return (
    <input
      type="number"
      inputMode="numeric"
      min="0"
      value={v}
      onChange={(e) => setV(e.target.value)}
      onBlur={() => {
        const n = parseInt(v)
        const next = n > 0 ? n : null
        if (next !== value) onCommit(next)
      }}
      className="h-9 w-24 rounded-lg border border-line bg-bg-2 px-2 text-sm font-normal normal-case tracking-normal text-text"
    />
  )
}

/* ---------------- One exercise ---------------- */

function ExerciseBlock({
  we,
  index,
  count,
  name,
  last,
  settings,
  onChange,
  onMove,
  onRemove,
}: {
  we: WorkoutExercise
  index: number
  count: number
  name: string
  last: ExerciseSession | undefined
  settings: Settings
  onChange: (fn: (we: WorkoutExercise) => WorkoutExercise) => void
  onMove: (dir: -1 | 1) => void
  onRemove: () => void
}) {
  const unit = settings.units.weight
  const [menu, setMenu] = useState(false)
  const prevSets = last ? doneSets(last.entry) : []

  return (
    <Card className="!p-0">
      <div className="flex items-center gap-2 px-4 pb-2 pt-3.5">
        <Link to={`/training/exercise/${we.exerciseId}`} className="min-w-0 flex-1 truncate font-display text-base font-bold hover:text-accent-ink">
          {name}
        </Link>
        <div className="relative">
          <IconButton label="Exercise options" onClick={() => setMenu((m) => !m)}>
            <MoreHorizontal />
          </IconButton>
          {menu && (
            <div className="absolute right-0 top-10 z-20 w-44 overflow-hidden rounded-lg border border-line bg-bg-2 py-1 shadow-xl" onMouseLeave={() => setMenu(false)}>
              {index > 0 && (
                <MenuItem icon={<ArrowUp />} onClick={() => (onMove(-1), setMenu(false))}>
                  Move up
                </MenuItem>
              )}
              {index < count - 1 && (
                <MenuItem icon={<ArrowDown />} onClick={() => (onMove(1), setMenu(false))}>
                  Move down
                </MenuItem>
              )}
              <MenuItem icon={<Trash2 />} onClick={() => (onRemove(), setMenu(false))}>
                Remove
              </MenuItem>
            </div>
          )}
        </div>
      </div>
      <p className="px-4 pb-2 text-xs text-text-2">
        {last ? (
          <>
            Last time ({format(parseDay(last.date), 'MMM d')}):{' '}
            <span className="text-text">{prevSets.map((s) => `${s.weightKg == null ? 'BW' : kgToDisplay(s.weightKg, unit)}×${s.reps ?? '–'}`).join(', ')}</span>
          </>
        ) : (
          'First time logging this. Today sets your baseline.'
        )}
      </p>

      <div className="grid grid-cols-[28px_1fr_1fr_40px_28px] items-center gap-x-2 gap-y-1.5 px-4 pb-3 text-[11px] font-semibold uppercase tracking-wide text-text-2">
        <span>Set</span>
        <span>{unit}</span>
        <span>Reps</span>
        <span className="text-center">Done</span>
        <span />
        {we.sets.map((s, i) => (
          <SetRow
            key={s.id}
            n={i + 1}
            set={s}
            prev={prevSets[i] ?? prevSets[prevSets.length - 1]}
            unit={unit}
            canDelete={we.sets.length > 1}
            onCommit={(patch) => onChange((x) => ({ ...x, sets: x.sets.map((y) => (y.id === s.id ? { ...y, ...patch } : y)) }))}
            onDelete={() => onChange((x) => ({ ...x, sets: x.sets.filter((y) => y.id !== s.id) }))}
          />
        ))}
      </div>
      <div className="flex items-center gap-2 border-t border-line px-4 py-2">
        <Button
          size="sm"
          variant="ghost"
          onClick={() =>
            onChange((x) => {
              const lastSet = x.sets[x.sets.length - 1]
              return { ...x, sets: [...x.sets, { ...newSet(), weightKg: lastSet?.weightKg ?? null }] }
            })
          }
        >
          <Plus /> Add set
        </Button>
        <input
          aria-label={`${name} notes`}
          defaultValue={we.notes}
          placeholder="Notes"
          onBlur={(e) => e.target.value !== we.notes && onChange((x) => ({ ...x, notes: e.target.value }))}
          className="ml-auto h-8 min-w-0 flex-1 bg-transparent text-right text-xs text-text-2 placeholder:text-text-2/50 focus:text-text focus:outline-none"
        />
      </div>
    </Card>
  )
}

function MenuItem({ icon, children, onClick }: { icon: React.ReactNode; children: React.ReactNode; onClick: () => void }) {
  return (
    <button type="button" onClick={onClick} className="flex w-full items-center gap-2 px-3 py-2 text-left text-sm hover:bg-card [&_svg]:size-4 [&_svg]:text-text-2">
      {icon}
      {children}
    </button>
  )
}

function SetRow({
  n,
  set,
  prev,
  unit,
  canDelete,
  onCommit,
  onDelete,
}: {
  n: number
  set: SetEntry
  prev: SetEntry | undefined
  unit: Settings['units']['weight']
  canDelete: boolean
  onCommit: (patch: Partial<SetEntry>) => void
  onDelete: () => void
}) {
  const toStr = (kg: number | null) => (kg == null ? '' : String(kgToDisplay(kg, unit)))
  const [wt, setWt] = useState(toStr(set.weightKg))
  const [reps, setReps] = useState(set.reps == null ? '' : String(set.reps))
  const repsRef = useRef<HTMLInputElement>(null)
  // Pick up changes made elsewhere (sync, unit switch) unless the user is typing in this row.
  const focused = useRef(false)
  useEffect(() => {
    if (!focused.current) {
      setWt(toStr(set.weightKg))
      setReps(set.reps == null ? '' : String(set.reps))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [set.weightKg, set.reps, unit])

  const parsed = () => {
    const w = parseFloat(wt)
    const r = parseInt(reps)
    return { weightKg: w >= 0 && wt.trim() !== '' ? displayToKg(w, unit) : null, reps: r > 0 ? r : null }
  }
  const commit = () => {
    focused.current = false
    const p = parsed()
    const sameW = p.weightKg == null ? set.weightKg == null : set.weightKg != null && Math.abs(p.weightKg - set.weightKg) < 0.001
    if (!sameW || p.reps !== set.reps) onCommit(p)
  }
  const toggle = () => {
    if (set.done) return onCommit({ done: false })
    let p = parsed()
    // Empty fields take last session's values, so repeating a set is one tap.
    if (p.reps == null && prev?.reps != null) p = { weightKg: p.weightKg ?? prev.weightKg, reps: prev.reps }
    else if (p.weightKg == null && wt.trim() === '' && prev?.weightKg != null) p = { ...p, weightKg: prev.weightKg }
    if (p.reps == null) return repsRef.current?.focus()
    setWt(toStr(p.weightKg))
    setReps(String(p.reps))
    onCommit({ ...p, done: true })
  }

  const inputCls = cx(
    'h-10 w-full rounded-lg border px-2 text-center font-display text-base font-bold normal-case tracking-normal tabular focus:border-accent focus:outline-none placeholder:font-medium placeholder:text-text-2/50',
    set.done ? 'border-transparent bg-accent-soft text-text' : 'border-line bg-bg-2 text-text',
  )
  return (
    <>
      <span className="text-center font-display text-sm font-bold text-text">{n}</span>
      <input
        aria-label={`Set ${n} weight`}
        inputMode="decimal"
        value={wt}
        placeholder={prev ? toStr(prev.weightKg) || 'BW' : '–'}
        onFocus={() => (focused.current = true)}
        onChange={(e) => setWt(e.target.value.replace(/[^0-9.]/g, ''))}
        onBlur={commit}
        className={inputCls}
      />
      <input
        ref={repsRef}
        aria-label={`Set ${n} reps`}
        inputMode="numeric"
        value={reps}
        placeholder={prev?.reps != null ? String(prev.reps) : '–'}
        onFocus={() => (focused.current = true)}
        onChange={(e) => setReps(e.target.value.replace(/[^0-9]/g, ''))}
        onBlur={commit}
        className={inputCls}
      />
      <button
        type="button"
        role="checkbox"
        aria-checked={set.done}
        aria-label={`Set ${n} done`}
        onMouseDown={(e) => e.preventDefault()}
        onClick={toggle}
        className={cx(
          'mx-auto flex size-9 items-center justify-center rounded-lg border transition-colors',
          set.done ? 'border-accent bg-accent text-on-accent' : 'border-line bg-bg-2 text-text-2 hover:border-accent',
        )}
      >
        <Check className="size-4" strokeWidth={3} />
      </button>
      <button
        type="button"
        aria-label={`Delete set ${n}`}
        disabled={!canDelete}
        onClick={onDelete}
        className="flex size-7 items-center justify-center rounded-md text-text-2 hover:text-accent-ink disabled:opacity-0"
      >
        <X className="size-4" />
      </button>
    </>
  )
}
