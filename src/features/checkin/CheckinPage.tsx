import { useLiveQuery } from 'dexie-react-hooks'
import { format } from 'date-fns'
import { Card, CardHeader, Note, PageHeader } from '../../components/ui'
import { db } from '../../lib/db'
import { parseDay } from '../../lib/dates'
import { CheckinForm, useTodayCheckin } from './Checkin'
import { useState } from 'react'
import { ClipboardCheck, History } from 'lucide-react'

export function CheckinPage() {
  const today = useTodayCheckin()
  const recent = useLiveQuery(() => db.checkins.orderBy('date').reverse().limit(30).toArray(), [])
  const [saved, setSaved] = useState(false)

  return (
    <>
      <PageHeader title="Daily check-in" subtitle="About 20 seconds. Just for you, no score." />
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader icon={<ClipboardCheck />} title={today ? 'Today (saved)' : 'Today'} />
          {today !== undefined && (
            <CheckinForm existing={today} submitLabel={today ? 'Update check-in' : 'Save check-in'} onSaved={() => setSaved(true)} />
          )}
          {saved && (
            <p role="status" className="mt-3 text-sm font-semibold text-accent-ink">
              Saved. Thanks for checking in.
            </p>
          )}
        </Card>
        <Card>
          <CardHeader icon={<History />} title="Recent check-ins" />
          {!recent?.length ? (
            <Note>Your check-ins will show up here.</Note>
          ) : (
            <ul className="flex flex-col divide-y divide-line">
              {recent.map((c) => (
                <li key={c.id} className="py-2.5">
                  <div className="flex items-baseline gap-2">
                    <span className="text-sm font-semibold">{format(parseDay(c.date), 'EEE, MMM d')}</span>
                    <span className="tabular ml-auto text-xs text-text-2">
                      Mood {c.mood}/5 · Energy {c.energy}/5{c.stress ? ` · Stress ${c.stress}/5` : ''}
                    </span>
                  </div>
                  {c.focus && <p className="mt-0.5 text-sm">Focus: {c.focus}</p>}
                  {c.note && <p className="mt-0.5 text-sm text-text-2">{c.note}</p>}
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </>
  )
}
