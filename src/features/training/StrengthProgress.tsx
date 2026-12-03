import { useLiveQuery } from 'dexie-react-hooks'
import { TrendingUp } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Card, CardHeader, Note, Segmented } from '../../components/ui'
import { rangeStart, RANGES, type RangeKey } from '../../lib/dates'
import { useSettings } from '../../lib/settings'
import { bestsOf, kgToDisplay, sessionsFor, strengthHistory, UNKNOWN_EXERCISE, useExercises } from '../../lib/training'
import { TrendLine, type Point } from './charts'

type Metric = 'e1rm' | 'top' | 'volume'

/** Strength over time for one exercise. Without `exerciseId`, lets you pick from exercises you've logged. */
export function StrengthProgress({ exerciseId, range: fixedRange }: { exerciseId?: string; range?: RangeKey }) {
  const settings = useSettings()
  const ex = useExercises()
  const history = useLiveQuery(strengthHistory, [])
  const [picked, setPicked] = useState<string | null>(null)
  const [metric, setMetric] = useState<Metric>('e1rm')
  const [ownRange, setRange] = useState<RangeKey>('90d')
  const range = fixedRange ?? ownRange

  // Exercises with history, most frequently logged first.
  const logged = useMemo(() => {
    const count = new Map<string, number>()
    for (const w of history ?? []) for (const we of w.exercises ?? []) if (we.sets.some((s) => s.done)) count.set(we.exerciseId, (count.get(we.exerciseId) ?? 0) + 1)
    return [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id)
  }, [history])

  useEffect(() => {
    if (!exerciseId && !picked && logged.length) setPicked(logged[0])
  }, [exerciseId, picked, logged])

  const id = exerciseId ?? picked
  const unit = settings?.units.weight ?? 'lb'

  const points: Point[] = useMemo(() => {
    if (!history || !id) return []
    const from = rangeStart(range)
    const byDate = new Map<string, { e1rm: number | null; top: number | null; volume: number; sets: number }>()
    for (const s of sessionsFor(history, id)) {
      if (s.date < from) continue
      const b = bestsOf([s.entry])
      const prev = byDate.get(s.date)
      byDate.set(s.date, {
        e1rm: Math.max(prev?.e1rm ?? 0, b.e1rm ?? 0) || null,
        top: Math.max(prev?.top ?? 0, b.weight ?? 0) || null,
        volume: (prev?.volume ?? 0) + (b.volume ?? 0),
        sets: (prev?.sets ?? 0) + s.entry.sets.filter((x) => x.done).length,
      })
    }
    return [...byDate.entries()]
      .map(([date, v]) => ({ date, raw: metric === 'e1rm' ? v.e1rm : metric === 'top' ? v.top : v.volume, sets: v.sets }))
      .filter((p) => p.raw)
      .map((p) => ({ date: p.date, value: kgToDisplay(p.raw!, unit), label: `${p.sets} working set${p.sets === 1 ? '' : 's'}` }))
  }, [history, id, range, metric, unit])

  if (!settings || !ex || !history) return <Card className="min-h-64">{null}</Card>

  const name = id ? (ex.byId.get(id) ?? UNKNOWN_EXERCISE(id)).name : ''
  const first = points[0]?.value
  const lastV = points[points.length - 1]?.value
  const change = points.length >= 2 && first ? lastV - first : null

  return (
    <Card>
      <CardHeader icon={<TrendingUp />} title="Strength progress" />
      {!exerciseId && (
        logged.length ? (
          <select
            aria-label="Exercise"
            value={id ?? ''}
            onChange={(e) => setPicked(e.target.value)}
            className="mb-3 h-10 w-full rounded-lg border border-line bg-bg-2 px-3 text-sm font-semibold"
          >
            {logged.map((eid) => (
              <option key={eid} value={eid}>
                {(ex.byId.get(eid) ?? UNKNOWN_EXERCISE(eid)).name}
              </option>
            ))}
          </select>
        ) : (
          <Note>Finish a workout and your strength trend for each exercise appears here.</Note>
        )
      )}
      {id && (
        <>
          <div className="mb-3 flex flex-col gap-2 sm:flex-row">
            <Segmented
              label="Metric"
              value={metric}
              onChange={setMetric}
              options={[
                { value: 'e1rm', label: 'Est. 1RM' },
                { value: 'top', label: 'Top set' },
                { value: 'volume', label: 'Volume' },
              ]}
            />
            {!fixedRange && <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />}
          </div>
          {points.length ? (
            <>
              <div className="mb-2 flex items-baseline gap-3">
                <span className="font-display tabular text-2xl font-extrabold">{lastV.toLocaleString()} <span className="text-sm font-semibold text-text-2">{unit}</span></span>
                {change != null && (
                  <span className="text-xs text-text-2 tabular">
                    {change >= 0 ? '+' : ''}
                    {Math.round(change * 10) / 10} {unit} over {points.length} sessions
                  </span>
                )}
              </div>
              <TrendLine data={points} name={metric === 'e1rm' ? 'Est. 1RM' : metric === 'top' ? 'Top set' : 'Volume'} format={(v) => `${Math.round(v).toLocaleString()}`} />
              <p className="mt-2 text-[11px] text-text-2">
                {metric === 'e1rm'
                  ? `${name}: estimated one-rep max from your best set each session (Epley formula). An estimate, not a test.`
                  : metric === 'top'
                    ? `${name}: heaviest completed set each session, in ${unit}.`
                    : `${name}: total weight × reps of completed sets each session, in ${unit}.`}
              </p>
            </>
          ) : (
            <Note>No weighted sets of {name} in this period.</Note>
          )}
        </>
      )}
    </Card>
  )
}
