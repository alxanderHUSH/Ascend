import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { History } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { Card, Note, PageHeader, Segmented, SourceBadge } from '../../components/ui'
import { db } from '../../lib/db'
import { parseDay } from '../../lib/dates'
import { doneSets, formatDistance, formatDuration, formatWeight, isDone, UNKNOWN_EXERCISE, useExercises, volumeKg } from '../../lib/training'
import type { Settings } from '../../lib/types'

export function HistoryPage({ settings }: { settings: Settings }) {
  const [kind, setKind] = useState<'all' | 'strength' | 'cardio'>('all')
  const ex = useExercises()
  const all = useLiveQuery(async () => (await db.workouts.orderBy('date').reverse().toArray()).filter(isDone), [])

  const months = useMemo(() => {
    const m = new Map<string, NonNullable<typeof all>>()
    for (const w of all ?? []) {
      if (kind !== 'all' && w.kind !== kind) continue
      const k = w.date.slice(0, 7)
      if (!m.has(k)) m.set(k, [])
      m.get(k)!.push(w)
    }
    return [...m.entries()]
  }, [all, kind])

  if (!all || !ex) return null
  const unit = settings.units.weight

  return (
    <>
      <PageHeader title="History" subtitle={`${all.length} completed session${all.length === 1 ? '' : 's'}`} />
      <div className="mb-4 max-w-sm">
        <Segmented
          label="Type"
          value={kind}
          onChange={setKind}
          options={[
            { value: 'all', label: 'All' },
            { value: 'strength', label: 'Strength' },
            { value: 'cardio', label: 'Cardio' },
          ]}
        />
      </div>
      {months.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-8 text-center">
          <History className="mx-auto mb-2 size-6 text-accent-ink" />
          <Note>No sessions yet. Everything you log shows up here, newest first.</Note>
        </div>
      ) : (
        <div className="flex flex-col gap-5">
          {months.map(([month, ws]) => (
            <section key={month}>
              <h2 className="mb-2 flex items-baseline gap-2 font-display text-sm font-bold">
                {format(parseDay(`${month}-01`), 'MMMM yyyy')}
                <span className="font-sans text-xs font-normal text-text-2">
                  {ws.length} session{ws.length === 1 ? '' : 's'}
                </span>
              </h2>
              <Card className="!p-0">
                <ul className="divide-y divide-line">
                  {ws.map((w) => {
                    const sets = (w.exercises ?? []).reduce((s, e) => s + doneSets(e).length, 0)
                    const vol = (w.exercises ?? []).reduce((s, e) => s + volumeKg(e), 0)
                    return (
                      <li key={w.id}>
                        <Link
                          to={w.kind === 'strength' ? `/training/workout/${w.id}` : `/training/cardio#${w.id}`}
                          className="flex items-start gap-3 px-4 py-3 hover:bg-card-hover"
                        >
                          <div className="w-12 shrink-0 text-xs text-text-2">
                            <div className="font-semibold text-text">{format(parseDay(w.date), 'd')}</div>
                            {format(parseDay(w.date), 'EEE')}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold">{w.kind === 'cardio' ? w.activity ?? w.name : w.name}</span>
                              <span className="rounded bg-bg-2 px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider text-text-2">{w.kind}</span>
                              {w.source === 'apple_health' && <SourceBadge source={w.source} />}
                            </div>
                            <p className="mt-0.5 truncate text-xs text-text-2">
                              {w.kind === 'strength'
                                ? (w.exercises ?? []).map((e) => (ex.byId.get(e.exerciseId) ?? UNKNOWN_EXERCISE(e.exerciseId)).name).join(' · ')
                                : formatDistance(w.distanceKm, settings.units.distance)}
                            </p>
                          </div>
                          <div className="shrink-0 text-right text-xs text-text-2 tabular">
                            <div>{formatDuration(w.durationMin)}</div>
                            {w.kind === 'strength' && (
                              <div>
                                {sets} sets{vol ? ` · ${formatWeight(vol, unit)}` : ''}
                              </div>
                            )}
                          </div>
                        </Link>
                      </li>
                    )
                  })}
                </ul>
              </Card>
            </section>
          ))}
        </div>
      )}
    </>
  )
}
