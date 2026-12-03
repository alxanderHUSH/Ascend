import { Check, Search, Star } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, cx, Input, Sheet } from '../../components/ui'
import { MUSCLE_GROUPS } from '../../data/exercises'
import { useSettings } from '../../lib/settings'
import { useExercises } from '../../lib/training'
import type { MuscleGroup } from '../../lib/types'
import { CustomExerciseSheet } from './CustomExerciseSheet'

/** Multi-select exercise picker. Favourites float to the top. */
export function ExercisePicker({
  open,
  onClose,
  onPick,
  title = 'Add exercises',
}: {
  open: boolean
  onClose: () => void
  onPick: (ids: string[]) => void
  title?: string
}) {
  const ex = useExercises()
  const settings = useSettings()
  const [q, setQ] = useState('')
  const [muscle, setMuscle] = useState<MuscleGroup | 'Favorites' | null>(null)
  const [picked, setPicked] = useState<string[]>([])
  const [creating, setCreating] = useState(false)

  useEffect(() => {
    if (open) {
      setPicked([])
      setQ('')
    }
  }, [open])

  const favs = useMemo(() => new Set(settings?.favoriteExercises ?? []), [settings?.favoriteExercises])
  const list = useMemo(() => {
    if (!ex) return []
    const term = q.trim().toLowerCase()
    return ex.all
      .filter((e) => (muscle === 'Favorites' ? favs.has(e.id) : !muscle || e.muscles.includes(muscle)))
      .filter((e) => !term || e.name.toLowerCase().includes(term) || e.equipment.toLowerCase().includes(term))
      .sort((a, b) => Number(favs.has(b.id)) - Number(favs.has(a.id)))
  }, [ex, q, muscle, favs])

  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))

  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={title}
      footer={
        <div className="flex items-center gap-2">
          <Button variant="ghost" onClick={() => setCreating(true)}>
            New custom exercise
          </Button>
          <Button
            variant="primary"
            className="ml-auto"
            disabled={!picked.length}
            onClick={() => {
              onPick(picked)
              onClose()
            }}
          >
            Add {picked.length || ''}
          </Button>
        </div>
      }
    >
      <div className="relative mb-3">
        <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-text-2" />
        <Input aria-label="Search exercises" placeholder="Search exercises or equipment" value={q} onChange={(e) => setQ(e.target.value)} className="pl-9" />
      </div>
      <div className="-mx-5 mb-3 flex gap-1.5 overflow-x-auto px-5 pb-1">
        {(['Favorites', ...MUSCLE_GROUPS] as const).map((m) => (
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
            {m === 'Favorites' ? '★ Favorites' : m}
          </button>
        ))}
      </div>
      <ul className="flex flex-col">
        {list.map((e) => {
          const on = picked.includes(e.id)
          return (
            <li key={e.id}>
              <button
                type="button"
                role="checkbox"
                aria-checked={on}
                onClick={() => toggle(e.id)}
                className={cx('flex w-full items-center gap-3 rounded-lg px-2 py-2.5 text-left', on ? 'bg-accent-soft' : 'hover:bg-card')}
              >
                <span className={cx('flex size-5 shrink-0 items-center justify-center rounded-md border', on ? 'border-accent bg-accent text-on-accent' : 'border-line')}>
                  {on && <Check className="size-3.5" strokeWidth={3} />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-sm font-semibold">
                    {e.name}
                    {favs.has(e.id) && <Star className="size-3 fill-accent text-accent-ink" />}
                  </span>
                  <span className="block truncate text-xs text-text-2">
                    {e.muscles.slice(0, 2).join(', ')} · {e.equipment}
                    {e.custom ? ' · Custom' : ''}
                  </span>
                </span>
              </button>
            </li>
          )
        })}
        {ex && !list.length && <p className="py-6 text-center text-sm text-text-2">No exercises match.</p>}
      </ul>
      <CustomExerciseSheet open={creating} onClose={() => setCreating(false)} onCreated={(id) => setPicked((p) => [...p, id])} />
    </Sheet>
  )
}
