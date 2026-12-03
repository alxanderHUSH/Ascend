import { format } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronDown, Pencil, Plus, Ruler, Scale, Trash2 } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import { Button, Card, CardHeader, cx, Field, IconButton, Input, Note, PageHeader, Segmented, Sheet, TextArea } from '../../components/ui'
import { db, remove, save } from '../../lib/db'
import { dayKey, parseDay, RANGES, rangeStart, type RangeKey } from '../../lib/dates'
import { bodyId, cmToDisplay, displayToCm, hasAnyBodyValue, lengthUnit, MEASUREMENTS } from '../../lib/progress'
import { displayToKg, kgToDisplay } from '../../lib/training'
import type { BodyEntry, MeasurementKey, Settings } from '../../lib/types'
import { TrendLine } from '../training/charts'

type Chart = 'weight' | 'fat' | 'muscle' | MeasurementKey

export function BodyPage({ settings }: { settings: Settings }) {
  const entries = useLiveQuery(() => db.body.orderBy('date').toArray(), [])
  const [editing, setEditing] = useState<string | null>(null) // date
  const [range, setRange] = useState<RangeKey>('90d')
  const [chart, setChart] = useState<Chart>('weight')
  const w = settings.units.weight
  const len = lengthUnit(w)

  const available = useMemo(() => {
    const has = (f: (b: BodyEntry) => number | null | undefined) => (entries ?? []).some((b) => f(b) != null)
    const list: { value: Chart; label: string }[] = []
    if (has((b) => b.weightKg)) list.push({ value: 'weight', label: 'Weight' })
    if (has((b) => b.bodyFatPct)) list.push({ value: 'fat', label: 'Body fat' })
    if (has((b) => b.muscleKg)) list.push({ value: 'muscle', label: 'Muscle' })
    for (const m of MEASUREMENTS) if (has((b) => b.measurementsCm[m.key])) list.push({ value: m.key, label: m.label })
    return list
  }, [entries])
  const active = available.some((a) => a.value === chart) ? chart : available[0]?.value

  const points = useMemo(() => {
    if (!entries || !active) return []
    const from = rangeStart(range)
    const val = (b: BodyEntry) =>
      active === 'weight'
        ? b.weightKg != null ? kgToDisplay(b.weightKg, w) : null
        : active === 'fat'
          ? b.bodyFatPct
          : active === 'muscle'
            ? b.muscleKg != null ? kgToDisplay(b.muscleKg, w) : null
            : b.measurementsCm[active] != null ? cmToDisplay(b.measurementsCm[active]!, w) : null
    return entries.filter((b) => b.date >= from).flatMap((b) => {
      const v = val(b)
      return v == null ? [] : [{ date: b.date, value: v }]
    })
  }, [entries, active, range, w])

  if (!entries) return null
  const latest = [...entries].reverse()
  const lastWeight = latest.find((b) => b.weightKg != null)
  const lastFat = latest.find((b) => b.bodyFatPct != null)
  const chartUnit = active === 'weight' || active === 'muscle' ? w : active === 'fat' ? '%' : len
  const change = points.length >= 2 ? points[points.length - 1].value - points[0].value : null

  return (
    <>
      <PageHeader
        title="Body"
        subtitle="Optional check-ins: weight, body composition and measurements"
        action={
          <Button variant="primary" onClick={() => setEditing(dayKey())}>
            <Plus /> Check-in
          </Button>
        }
      />

      {entries.length === 0 ? (
        <div className="rounded-xl border border-dashed border-line p-6 text-center">
          <Scale className="mx-auto mb-2 size-6 text-accent-ink" />
          <h2 className="font-display font-bold">No body check-ins yet</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-text-2">
            Log whatever you like, whenever you like: weight, a body-fat estimate from a scale, or tape measurements. Every
            field is optional. Strength, energy and consistency count just as much as these numbers.
          </p>
          <Button variant="primary" className="mt-4" onClick={() => setEditing(dayKey())}>
            <Plus /> First check-in
          </Button>
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
          <Card>
            <CardHeader icon={<Scale />} title="Trend" meta={chartUnit} />
            {available.length > 0 && (
              <div className="mb-3 flex flex-col gap-2">
                <select
                  aria-label="Measurement"
                  value={active}
                  onChange={(e) => setChart(e.target.value as Chart)}
                  className="h-10 w-full rounded-lg border border-line bg-bg-2 px-3 text-sm font-semibold"
                >
                  {available.map((a) => (
                    <option key={a.value} value={a.value}>
                      {a.label}
                    </option>
                  ))}
                </select>
                <Segmented label="Time range" value={range} onChange={setRange} options={RANGES} />
              </div>
            )}
            {points.length ? (
              <>
                <TrendLine data={points} name={available.find((a) => a.value === active)?.label ?? ''} format={(v) => `${Math.round(v * 10) / 10}`} />
                {change != null && (
                  <p className="mt-2 text-xs text-text-2">
                    {change > 0 ? '+' : ''}
                    {Math.round(change * 10) / 10} {chartUnit} between {format(parseDay(points[0].date), 'MMM d')} and{' '}
                    {format(parseDay(points[points.length - 1].date), 'MMM d')}.
                  </p>
                )}
              </>
            ) : (
              <Note>No values for this in the selected period.</Note>
            )}
          </Card>

          <div className="flex flex-col gap-4">
            <Card>
              <CardHeader icon={<Ruler />} title="Latest" />
              <dl className="grid grid-cols-2 gap-2">
                <Latest label="Weight" v={lastWeight ? `${kgToDisplay(lastWeight.weightKg!, w)} ${w}` : '–'} date={lastWeight?.date} />
                <Latest label="Body fat" v={lastFat ? `${lastFat.bodyFatPct}%` : '–'} date={lastFat?.date} />
                {MEASUREMENTS.map((m) => {
                  const e = latest.find((b) => b.measurementsCm[m.key] != null)
                  return e ? <Latest key={m.key} label={m.label} v={`${cmToDisplay(e.measurementsCm[m.key]!, w)} ${len}`} date={e.date} /> : null
                })}
              </dl>
            </Card>
          </div>

          <Card className="!p-0 lg:col-span-2">
            <h2 className="border-b border-line px-4 py-3 font-display text-[15px] font-bold">History</h2>
            <ul className="divide-y divide-line">
              {latest.map((b) => (
                <li key={b.id} className="flex items-center gap-3 px-4 py-2.5">
                  <div className="w-24 shrink-0 text-sm font-semibold">{format(parseDay(b.date), 'MMM d, yyyy')}</div>
                  <div className="min-w-0 flex-1 truncate text-sm text-text-2">{summary(b, settings)}</div>
                  <IconButton label={`Edit ${b.date}`} onClick={() => setEditing(b.date)}>
                    <Pencil />
                  </IconButton>
                </li>
              ))}
            </ul>
          </Card>
        </div>
      )}

      <BodySheet date={editing} onClose={() => setEditing(null)} settings={settings} />
    </>
  )
}

function Latest({ label, v, date }: { label: string; v: string; date?: string }) {
  return (
    <div className="rounded-lg bg-bg-2 px-3 py-2">
      <dt className="text-[11px] text-text-2">{label}</dt>
      <dd className="font-display tabular text-lg font-bold">{v}</dd>
      {date && <dd className="text-[10px] text-text-2">{format(parseDay(date), 'MMM d')}</dd>}
    </div>
  )
}

function summary(b: BodyEntry, s: Settings) {
  const w = s.units.weight
  const parts: string[] = []
  if (b.weightKg != null) parts.push(`${kgToDisplay(b.weightKg, w)} ${w}`)
  if (b.bodyFatPct != null) parts.push(`${b.bodyFatPct}% fat`)
  if (b.muscleKg != null) parts.push(`${kgToDisplay(b.muscleKg, w)} ${w} muscle`)
  for (const m of MEASUREMENTS) if (b.measurementsCm[m.key] != null) parts.push(`${m.label.toLowerCase()} ${cmToDisplay(b.measurementsCm[m.key]!, w)}`)
  if (b.notes) parts.push(`“${b.notes}”`)
  return parts.join(' · ')
}

const num = (s: string) => {
  const v = parseFloat(s)
  return Number.isFinite(v) && v > 0 ? v : null
}

export function BodySheet({ date: initialDate, onClose, settings }: { date: string | null; onClose: () => void; settings: Settings }) {
  const w = settings.units.weight
  const len = lengthUnit(w)
  const [date, setDate] = useState(dayKey())
  const existing = useLiveQuery(async () => (initialDate ? ((await db.body.get(bodyId(date))) ?? null) : null), [initialDate, date])
  const [weight, setWeight] = useState('')
  const [fat, setFat] = useState('')
  const [muscle, setMuscle] = useState('')
  const [meas, setMeas] = useState<Partial<Record<MeasurementKey, string>>>({})
  const [notes, setNotes] = useState('')
  const [showMeas, setShowMeas] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (initialDate) setDate(initialDate)
  }, [initialDate])

  // Fill the form from the saved entry for the chosen date (or clear it).
  useEffect(() => {
    if (existing === undefined) return
    const e = existing
    setWeight(e?.weightKg != null ? String(kgToDisplay(e.weightKg, w)) : '')
    setFat(e?.bodyFatPct != null ? String(e.bodyFatPct) : '')
    setMuscle(e?.muscleKg != null ? String(kgToDisplay(e.muscleKg, w)) : '')
    setMeas(Object.fromEntries(Object.entries(e?.measurementsCm ?? {}).map(([k, v]) => [k, String(cmToDisplay(v!, w))])))
    setNotes(e?.notes ?? '')
    setShowMeas(Object.keys(e?.measurementsCm ?? {}).length > 0)
    setError(null)
  }, [existing, w])

  if (!initialDate) return null

  const submit = async () => {
    const wt = num(weight)
    const bf = num(fat)
    const mu = num(muscle)
    if (wt != null && (displayToKg(wt, w) < 20 || displayToKg(wt, w) > 350)) return setError(`That weight doesn't look right. Check the unit (${w}).`)
    if (bf != null && bf > 75) return setError('Body fat should be a percentage between 1 and 75.')
    const measurementsCm: Partial<Record<MeasurementKey, number>> = {}
    for (const m of MEASUREMENTS) {
      const v = num(meas[m.key] ?? '')
      if (v != null) measurementsCm[m.key] = Math.round(displayToCm(v, w) * 10) / 10
    }
    const entry = {
      id: bodyId(date),
      createdAt: existing?.createdAt,
      date,
      weightKg: wt != null ? Math.round(displayToKg(wt, w) * 100) / 100 : null,
      bodyFatPct: bf != null ? Math.round(bf * 10) / 10 : null,
      muscleKg: mu != null ? Math.round(displayToKg(mu, w) * 100) / 100 : null,
      measurementsCm,
      notes: notes.trim(),
    }
    if (!hasAnyBodyValue(entry) && !entry.notes) return setError('Enter at least one value.')
    await save<BodyEntry>('body', entry)
    onClose()
  }

  return (
    <Sheet
      open
      onClose={onClose}
      title={existing ? 'Edit body check-in' : 'Body check-in'}
      footer={
        <div className="flex gap-2">
          {existing && (
            <Button
              variant="danger"
              onClick={async () => {
                if (!confirm(`Delete the check-in for ${format(parseDay(date), 'MMM d')}?`)) return
                await remove('body', existing.id)
                onClose()
              }}
            >
              <Trash2 /> Delete
            </Button>
          )}
          <Button variant="primary" className="ml-auto" onClick={submit}>
            Save
          </Button>
        </div>
      }
    >
      <div className="flex flex-col gap-4">
        <Field label="Date">{(id) => <Input id={id} type="date" value={date} max={dayKey()} onChange={(e) => e.target.value && setDate(e.target.value)} />}</Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label={`Weight (${w})`}>
            {(id) => <Input id={id} type="number" inputMode="decimal" step="0.1" min="0" value={weight} onChange={(e) => setWeight(e.target.value)} />}
          </Field>
          <Field label="Body fat (%)" hint="Estimate, e.g. from a smart scale">
            {(id) => <Input id={id} type="number" inputMode="decimal" step="0.1" min="0" max="75" value={fat} onChange={(e) => setFat(e.target.value)} />}
          </Field>
          <Field label={`Muscle mass (${w})`} hint="If your scale reports it">
            {(id) => <Input id={id} type="number" inputMode="decimal" step="0.1" min="0" value={muscle} onChange={(e) => setMuscle(e.target.value)} />}
          </Field>
        </div>
        <button
          type="button"
          onClick={() => setShowMeas((v) => !v)}
          className="flex items-center gap-1.5 text-sm font-semibold text-accent-ink"
          aria-expanded={showMeas}
        >
          <ChevronDown className={cx('size-4 transition-transform', showMeas && 'rotate-180')} /> Measurements ({len})
        </button>
        {showMeas && (
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {MEASUREMENTS.map((m) => (
              <Field key={m.key} label={m.label}>
                {(id) => (
                  <Input
                    id={id}
                    type="number"
                    inputMode="decimal"
                    step="0.1"
                    min="0"
                    value={meas[m.key] ?? ''}
                    onChange={(e) => setMeas((x) => ({ ...x, [m.key]: e.target.value }))}
                  />
                )}
              </Field>
            ))}
          </div>
        )}
        <Field label="Notes">{(id) => <TextArea id={id} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" className="min-h-16" />}</Field>
        {error && (
          <p role="alert" className="text-sm text-accent-ink">
            {error}
          </p>
        )}
      </div>
    </Sheet>
  )
}
