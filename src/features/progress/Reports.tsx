import { useLiveQuery } from 'dexie-react-hooks'
import { ChevronLeft, ChevronRight, ClipboardCheck, Droplets, Dumbbell, Footprints, Moon, Printer, Salad, Scale, Share2, Sparkles, Trophy } from 'lucide-react'
import { useMemo, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Button, Card, CardHeader, IconButton, Note, Segmented } from '../../components/ui'
import { dayKey, parseDay } from '../../lib/dates'
import { highlights, isEmpty, periodOf, shiftPeriod, summarize, type Period, type ReportKind, type Summary } from '../../lib/reports'
import { formatDistance, kgToDisplay, UNKNOWN_EXERCISE, useExercises } from '../../lib/training'
import type { Settings } from '../../lib/types'
import { formatHours, formatVolume } from '../../lib/units'

const KINDS = [
  { value: 'week' as const, label: 'Week' },
  { value: 'month' as const, label: 'Month' },
]

const r0 = (n: number) => Math.round(n).toLocaleString()
const r1 = (n: number) => (Math.round(n * 10) / 10).toLocaleString()

function usePeriod() {
  const [params, setParams] = useSearchParams()
  const kind: ReportKind = params.get('period') === 'month' ? 'month' : 'week'
  const at = params.get('at')
  const period = useMemo(() => periodOf(kind, at && /^\d{4}-\d{2}-\d{2}$/.test(at) ? parseDay(at) : new Date()), [kind, at])
  const go = (p: Period) => setParams({ period: p.kind, at: p.start }, { replace: true })
  return { period, go, setKind: (k: ReportKind) => setParams(k === 'week' ? {} : { period: k }, { replace: true }) }
}

export function ReportsPage({ settings }: { settings: Settings }) {
  const { period, go, setKind } = usePeriod()
  const prevPeriod = shiftPeriod(period, -1)
  const isCurrent = period.end >= dayKey() // includes the last day of the period, which isn't over yet
  const data = useLiveQuery(
    async () => ({ cur: await summarize(period, settings), prev: await summarize(prevPeriod, settings) }),
    [period.start, period.kind, settings.goals, settings.units],
  )
  const ex = useExercises()
  const [shared, setShared] = useState<string | null>(null)

  const unitName = period.kind === 'week' ? 'week' : 'month'
  const text = data ? reportText(period, data.cur, data.prev, settings) : ''

  async function share() {
    setShared(null)
    try {
      if (navigator.share) await navigator.share({ title: `Ascend report · ${period.label}`, text })
      else {
        await navigator.clipboard.writeText(text)
        setShared('Copied to clipboard.')
      }
    } catch (e) {
      if ((e as Error).name !== 'AbortError') setShared('Could not share. Try Print instead.')
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <h1 className="sr-only">Reports</h1>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Segmented label="Report period" value={period.kind} onChange={(k) => setKind(k)} options={KINDS} />
        <div className="ml-auto flex items-center gap-1">
          <IconButton label={`Previous ${unitName}`} onClick={() => go(prevPeriod)}>
            <ChevronLeft />
          </IconButton>
          <IconButton label={`Next ${unitName}`} onClick={() => go(shiftPeriod(period, 1))} disabled={isCurrent}>
            <ChevronRight />
          </IconButton>
        </div>
      </div>

      <header className="flex flex-wrap items-end gap-3">
        <div className="min-w-0">
          <p className="text-xs font-bold uppercase tracking-[0.14em] text-accent-ink">{period.kind === 'week' ? 'Weekly report' : 'Monthly report'}</p>
          <h2 className="mt-1 font-display text-xl font-extrabold tracking-tight sm:text-2xl">{period.label}</h2>
          {isCurrent && period.elapsed > 0 && (
            <p className="mt-0.5 text-xs text-text-2">
              In progress · day {period.elapsed} of {period.days}. Compared with last {unitName} in full.
            </p>
          )}
        </div>
        {data && !isEmpty(data.cur) && (
          <div className="ml-auto flex gap-2 print:hidden">
            <Button size="sm" onClick={share}>
              <Share2 /> Share
            </Button>
            <Button size="sm" onClick={() => window.print()}>
              <Printer /> Print / PDF
            </Button>
          </div>
        )}
      </header>
      {shared && (
        <p role="status" className="text-sm text-text-2">
          {shared}
        </p>
      )}

      {!data ? null : period.elapsed === 0 ? (
        <Card>
          <Note>This {unitName} hasn’t started yet.</Note>
        </Card>
      ) : isEmpty(data.cur) ? (
        <Card>
          <Note>Nothing was logged this {unitName}. Reports fill in from your workouts, food, water, sleep, habits, body check-ins and Apple Health data.</Note>
        </Card>
      ) : (
        <Body period={period} cur={data.cur} prev={data.prev} settings={settings} exName={(id) => (ex?.byId.get(id) ?? UNKNOWN_EXERCISE(id)).name} />
      )}
    </div>
  )
}

function Body({ period, cur, prev, settings, exName }: { period: Period; cur: Summary; prev: Summary; settings: Settings; exName: (id: string) => string }) {
  const u = settings.units
  const g = settings.goals
  const hl = highlights(period, cur, prev, settings)
  const prevLabel = period.kind === 'week' ? 'Last week' : 'Last month'
  const wt = (kg: number) => `${r1(kgToDisplay(kg, u.weight))} ${u.weight}`

  return (
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2 print:grid-cols-2">
      {hl.length > 0 && (
        <Card className="md:col-span-2 print:col-span-2">
          <CardHeader icon={<Sparkles />} title="Highlights" />
          <ul className="flex flex-col gap-1.5">
            {hl.map((l) => (
              <li key={l} className="flex gap-2 text-sm">
                <span className="mt-[7px] size-1.5 shrink-0 rounded-full bg-accent" />
                {l}
              </li>
            ))}
          </ul>
        </Card>
      )}

      {(cur.workouts > 0 || prev.workouts > 0) && (
        <Section icon={<Dumbbell />} title="Training" prevLabel={prevLabel}>
          <Row label="Workouts" cur={cur.workouts} prev={prev.workouts} fmt={r0} />
          {(cur.strength > 0 || prev.strength > 0) && <Row label="Strength sessions" cur={cur.strength} prev={prev.strength} fmt={r0} />}
          {(cur.cardio > 0 || prev.cardio > 0) && <Row label="Cardio sessions" cur={cur.cardio} prev={prev.cardio} fmt={r0} />}
          {(cur.minutes > 0 || prev.minutes > 0) && <Row label="Time training" cur={cur.minutes} prev={prev.minutes} fmt={(m) => `${r0(m)} min`} />}
          {(cur.volumeKg > 0 || prev.volumeKg > 0) && <Row label="Strength volume" cur={cur.volumeKg} prev={prev.volumeKg} fmt={(kg) => `${r0(kgToDisplay(kg, u.weight))} ${u.weight}`} />}
          {(cur.distanceKm > 0 || prev.distanceKm > 0) && <Row label="Cardio distance" cur={cur.distanceKm} prev={prev.distanceKm} fmt={(km) => formatDistance(km, u.distance)} />}
          {period.kind === 'week' && g.workoutsPerWeek > 0 && <Row label="Weekly goal" cur={g.workoutsPerWeek} fmt={r0} />}
        </Section>
      )}

      {cur.prs.length > 0 && (
        <Section icon={<Trophy />} title="Personal records">
          <ul className="flex flex-col gap-1.5">
            {cur.prs.map((p, i) => (
              <li key={i} className="flex items-baseline gap-2 text-sm">
                <span className="min-w-0 flex-1 truncate font-semibold">{exName(p.exerciseId)}</span>
                <span className="tabular text-text-2">
                  {p.kind === 'reps' ? `${p.value} reps` : `${p.kind === 'e1rm' ? 'est. 1RM ' : ''}${wt(p.value)}`}
                </span>
              </li>
            ))}
          </ul>
        </Section>
      )}

      {(cur.foodDays > 0 || prev.foodDays > 0) && (
        <Section icon={<Salad />} title="Nutrition" prevLabel={prevLabel} note="Averages are over the days you logged food.">
          <Row label="Days logged" cur={cur.foodDays} prev={prev.foodDays} fmt={r0} />
          <Row label="Avg calories" cur={cur.avgCalories} prev={prev.avgCalories} fmt={(c) => `${r0(c)} kcal`} />
          <Row label="Avg protein" cur={cur.avgProteinG} prev={prev.avgProteinG} fmt={(p) => `${r0(p)} g`} />
          {g.calories != null && <Row label="Calorie goal" cur={g.calories} fmt={(c) => `${r0(c)} kcal`} />}
          {g.proteinG != null && <Row label="Protein goal" cur={g.proteinG} fmt={(p) => `${r0(p)} g`} />}
        </Section>
      )}

      {(cur.waterDays > 0 || prev.waterDays > 0) && (
        <Section icon={<Droplets />} title="Water" prevLabel={prevLabel}>
          <Row label="Avg per logged day" cur={cur.waterAvgMl} prev={prev.waterAvgMl} fmt={(ml) => formatVolume(ml, u.volume)} />
          <Row label={`Days at goal (${formatVolume(g.waterMl, u.volume)})`} cur={cur.waterGoalDays} prev={prev.waterGoalDays} fmt={r0} />
        </Section>
      )}

      {(cur.sleepNights > 0 || prev.sleepNights > 0) && (
        <Section icon={<Moon />} title="Sleep" prevLabel={prevLabel}>
          <Row label="Nights recorded" cur={cur.sleepNights} prev={prev.sleepNights} fmt={r0} />
          <Row label="Average" cur={cur.sleepAvg} prev={prev.sleepAvg} fmt={formatHours} />
          <Row label={`Nights at ${g.sleepHours}h+`} cur={cur.sleepGoalNights} prev={prev.sleepGoalNights} fmt={r0} />
        </Section>
      )}

      {(cur.stepsAvg != null || cur.activeKcalAvg != null || cur.exerciseMinAvg != null || cur.restingHrAvg != null) && (
        <Section icon={<Footprints />} title="Activity" prevLabel={prevLabel} note="Daily averages from Apple Health.">
          {cur.stepsAvg != null && <Row label="Steps" cur={cur.stepsAvg} prev={prev.stepsAvg} fmt={r0} />}
          {cur.activeKcalAvg != null && <Row label="Active energy" cur={cur.activeKcalAvg} prev={prev.activeKcalAvg} fmt={(k) => `${r0(k)} kcal`} />}
          {cur.exerciseMinAvg != null && <Row label="Exercise minutes" cur={cur.exerciseMinAvg} prev={prev.exerciseMinAvg} fmt={(m) => `${r0(m)} min`} />}
          {cur.restingHrAvg != null && <Row label="Resting heart rate" cur={cur.restingHrAvg} prev={prev.restingHrAvg} fmt={(b) => `${r0(b)} bpm`} />}
        </Section>
      )}

      {((cur.habitsPossible > 0 && (cur.habitsDone > 0 || prev.habitsDone > 0)) || cur.checkins > 0) && (
        <Section icon={<ClipboardCheck />} title="Habits & check-ins" prevLabel={prevLabel}>
          {cur.habitsPossible > 0 && (
            <Row label="Habits done" cur={cur.habitsDone} prev={prev.habitsPossible ? prev.habitsDone : null} fmt={r0} suffix={` of ${cur.habitsPossible}`} />
          )}
          {(cur.checkins > 0 || prev.checkins > 0) && <Row label="Check-ins" cur={cur.checkins} prev={prev.checkins} fmt={r0} />}
          {cur.moodAvg != null && <Row label="Avg mood" cur={cur.moodAvg} prev={prev.moodAvg} fmt={(m) => `${r1(m)}/5`} />}
          {cur.energyAvg != null && <Row label="Avg energy" cur={cur.energyAvg} prev={prev.energyAvg} fmt={(m) => `${r1(m)}/5`} />}
        </Section>
      )}

      {(cur.weightEndKg != null || cur.bodyFatEnd != null || cur.photos > 0) && (
        <Section icon={<Scale />} title="Body">
          {cur.weightEndKg != null && (
            <KV label="Weight" value={cur.weightStartKg !== cur.weightEndKg ? `${wt(cur.weightStartKg!)} → ${wt(cur.weightEndKg)}` : wt(cur.weightEndKg)} />
          )}
          {cur.bodyFatEnd != null && (
            <KV label="Body fat" value={cur.bodyFatStart !== cur.bodyFatEnd ? `${r1(cur.bodyFatStart!)}% → ${r1(cur.bodyFatEnd)}%` : `${r1(cur.bodyFatEnd)}%`} />
          )}
          {cur.photos > 0 && <KV label="Progress photos" value={r0(cur.photos)} />}
        </Section>
      )}
    </div>
  )
}

function Section({ icon, title, prevLabel, note, children }: { icon: ReactNode; title: string; prevLabel?: string; note?: string; children: ReactNode }) {
  return (
    <Card className="break-inside-avoid">
      <CardHeader icon={icon} title={title} />
      {prevLabel && (
        <div className="mb-1 flex text-[11px] font-semibold uppercase tracking-wider text-text-2">
          <span className="flex-1" />
          <span className="w-24 text-right">This</span>
          <span className="w-24 text-right">{prevLabel}</span>
        </div>
      )}
      <div className="flex flex-col divide-y divide-line">{children}</div>
      {note && <p className="mt-2 text-xs text-text-2">{note}</p>}
    </Card>
  )
}

function Row({ label, cur, prev, fmt, suffix = '' }: { label: string; cur: number | null; prev?: number | null; fmt: (n: number) => string; suffix?: string }) {
  return (
    <div className="flex items-baseline py-2 text-sm">
      <span className="min-w-0 flex-1 text-text-2">{label}</span>
      <span className="tabular w-24 text-right font-semibold">{cur == null ? '–' : fmt(cur) + suffix}</span>
      {prev !== undefined && <span className="tabular w-24 text-right text-text-2">{prev == null ? '–' : fmt(prev)}</span>}
    </div>
  )
}

function KV({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline gap-3 py-2 text-sm">
      <span className="flex-1 text-text-2">{label}</span>
      <span className="tabular text-right font-semibold">{value}</span>
    </div>
  )
}

/** Plain-text version for sharing. Same numbers as the page. */
export function reportText(p: Period, cur: Summary, prev: Summary, s: Settings): string {
  const u = s.units
  const lines = [`Ascend ${p.kind === 'week' ? 'weekly' : 'monthly'} report · ${p.label}`]
  const hl = highlights(p, cur, prev, s)
  if (hl.length) lines.push('', ...hl.map((h) => `• ${h}`))
  lines.push('')
  if (cur.workouts) lines.push(`Workouts: ${cur.workouts}${cur.minutes ? ` (${r0(cur.minutes)} min)` : ''}`)
  if (cur.distanceKm) lines.push(`Cardio distance: ${formatDistance(cur.distanceKm, u.distance)}`)
  if (cur.foodDays && cur.avgCalories != null) lines.push(`Food: ${cur.foodDays} days logged, avg ${r0(cur.avgCalories)} kcal, ${r0(cur.avgProteinG ?? 0)} g protein`)
  if (cur.waterAvgMl != null) lines.push(`Water: avg ${formatVolume(cur.waterAvgMl, u.volume)}, goal met ${cur.waterGoalDays} days`)
  if (cur.sleepAvg != null) lines.push(`Sleep: avg ${formatHours(cur.sleepAvg)} over ${cur.sleepNights} nights`)
  if (cur.stepsAvg != null) lines.push(`Steps: avg ${r0(cur.stepsAvg)} a day`)
  if (cur.habitsPossible && cur.habitsDone) lines.push(`Habits: ${cur.habitsDone} of ${cur.habitsPossible} done`)
  if (cur.weightEndKg != null)
    lines.push(`Weight: ${cur.weightStartKg !== cur.weightEndKg ? `${r1(kgToDisplay(cur.weightStartKg!, u.weight))} → ` : ''}${r1(kgToDisplay(cur.weightEndKg, u.weight))} ${u.weight}`)
  return lines.join('\n').trim()
}
