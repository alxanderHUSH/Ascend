import { format } from 'date-fns'
import { Bell, BellRing, Cloud, Database, Download, HeartPulse, LayoutGrid, Palette, Plus, Ruler, ShieldCheck, Target, Trash2, Upload, UserRound } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useLocation } from 'react-router-dom'
import { Button, Card, cx, Field, IconButton, Input, Note, PageHeader, Segmented, Toggle } from '../components/ui'
import { useAuth } from '../lib/auth'
import { downloadBlob, exportAll, importAll, wipeLocal } from '../lib/backup'
import { deleteAllCloudPhotos } from '../lib/photos'
import { db, uid } from '../lib/db'
import { currentSubscription, disablePush, enablePush, pushSupport, sendTestPush } from '../lib/push'
import { dayKey } from '../lib/dates'
import { updateSettings } from '../lib/settings'
import { supabase } from '../lib/supabase'
import type { Goals, Reminder, ReminderType, Settings, ThemeChoice } from '../lib/types'
import { displayToMl, mlToDisplay } from '../lib/units'
import { CustomizeSheet } from './Dashboard'
import { AppleHealthPanel } from '../features/health/AppleHealthSetup'

function Section({ id, icon, title, children }: { id: string; icon: ReactNode; title: string; children: ReactNode }) {
  return (
    <Card as="section" className="scroll-mt-20">
      <div id={id} className="mb-4 flex items-center gap-2 [&_svg]:size-[18px] [&_svg]:text-accent-ink">
        {icon}
        <h2 className="font-display text-base font-bold">{title}</h2>
      </div>
      {children}
    </Card>
  )
}

export function ProfilePage({ settings }: { settings: Settings }) {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }, [hash])

  return (
    <>
      <PageHeader title="Profile & settings" />
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <ProfileSection settings={settings} />
          <AppearanceSection settings={settings} />
          <UnitsSection settings={settings} />
          <GoalsSection settings={settings} />
          <DashboardSection settings={settings} />
        </div>
        <div className="flex flex-col gap-4">
          <RemindersSection settings={settings} />
          <AppleHealthSection />
          <AccountSection />
          <DataSection />
          <PrivacySection />
        </div>
      </div>
    </>
  )
}

/* ---------------- Profile ---------------- */
function ProfileSection({ settings }: { settings: Settings }) {
  return (
    <Section id="profile" icon={<UserRound />} title="Profile">
      <div className="flex flex-col gap-4">
        <Field label="Name">
          {(id) => (
            <Input
              id={id}
              defaultValue={settings.name}
              placeholder="What should Ascend call you?"
              onBlur={(e) => e.target.value.trim() !== settings.name && updateSettings({ name: e.target.value.trim() })}
            />
          )}
        </Field>
      </div>
    </Section>
  )
}

/* ---------------- Appearance ---------------- */
const THEMES: { value: ThemeChoice; label: string; swatch: [string, string, string] }[] = [
  { value: 'midnight', label: 'Midnight / Blue', swatch: ['#050607', '#141921', '#4DA3FF'] },
  { value: 'bluewhite', label: 'Blue / White', swatch: ['#F5F7FB', '#FFFFFF', '#2563EB'] },
  { value: 'system', label: 'Match device', swatch: ['#111111', '#FFFFFF', '#888888'] },
]
function AppearanceSection({ settings }: { settings: Settings }) {
  return (
    <Section id="appearance" icon={<Palette />} title="Appearance">
      <div role="radiogroup" aria-label="Theme" className="grid grid-cols-3 gap-2">
        {THEMES.map((t) => (
          <button
            key={t.value}
            type="button"
            role="radio"
            aria-checked={settings.theme === t.value}
            onClick={() => updateSettings({ theme: t.value })}
            className={cx(
              'rounded-lg border p-2.5 text-left transition-colors',
              settings.theme === t.value ? 'border-accent ring-1 ring-accent' : 'border-line hover:border-accent/50',
            )}
          >
            <div className="mb-2 flex h-10 overflow-hidden rounded-md border border-line">
              {t.swatch.map((c, i) => (
                <span key={i} className="flex-1" style={{ background: c }} />
              ))}
            </div>
            <span className="text-xs font-semibold">{t.label}</span>
          </button>
        ))}
      </div>
      <p className="mt-3 text-xs text-text-2">
        Midnight / Blue is the dark mode, Blue / White the light mode. “Match device” follows your phone or computer.
      </p>
    </Section>
  )
}

/* ---------------- Units ---------------- */
function UnitsSection({ settings }: { settings: Settings }) {
  const u = settings.units
  const set = (patch: Partial<Settings['units']>) => updateSettings({ units: patch })
  return (
    <Section id="units" icon={<Ruler />} title="Units">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Weight">{() => <Segmented label="Weight unit" value={u.weight} options={[{ value: 'lb', label: 'lb' }, { value: 'kg', label: 'kg' }]} onChange={(v) => set({ weight: v })} />}</Field>
        <Field label="Distance">{() => <Segmented label="Distance unit" value={u.distance} options={[{ value: 'mi', label: 'mi' }, { value: 'km', label: 'km' }]} onChange={(v) => set({ distance: v })} />}</Field>
        <Field label="Liquids">{() => <Segmented label="Volume unit" value={u.volume} options={[{ value: 'oz', label: 'fl oz' }, { value: 'ml', label: 'ml' }]} onChange={(v) => set({ volume: v })} />}</Field>
      </div>
      <p className="mt-3 text-xs text-text-2">Data is stored in metric and converted for display, so switching units never changes your history.</p>
    </Section>
  )
}

/* ---------------- Goals ---------------- */
function NumberSetting({
  label,
  value,
  onCommit,
  placeholder,
  hint,
  step = '1',
}: {
  label: string
  value: number | null
  onCommit: (v: number | null) => void
  placeholder?: string
  hint?: string
  step?: string
}) {
  const [v, setV] = useState(value == null ? '' : String(value))
  useEffect(() => setV(value == null ? '' : String(value)), [value])
  return (
    <Field label={label} hint={hint}>
      {(id) => (
        <Input
          id={id}
          type="number"
          inputMode="decimal"
          min="0"
          step={step}
          value={v}
          placeholder={placeholder}
          onChange={(e) => setV(e.target.value)}
          onBlur={() => {
            const n = parseFloat(v)
            const next = v.trim() === '' || !(n >= 0) ? null : n
            if (next !== value) onCommit(next)
          }}
        />
      )}
    </Field>
  )
}

function GoalsSection({ settings }: { settings: Settings }) {
  const g = settings.goals
  const unit = settings.units.volume
  const set = (patch: Partial<Goals>) => updateSettings({ goals: patch })
  const servings = settings.waterServingsMl
  return (
    <Section id="goals" icon={<Target />} title="Goals">
      <div className="grid grid-cols-2 gap-3">
        <NumberSetting label={`Water per day (${unit})`} value={mlToDisplay(g.waterMl, unit)} onCommit={(v) => v && set({ waterMl: Math.round(displayToMl(v, unit)) })} />
        <NumberSetting label="Sleep (hours)" step="0.5" value={g.sleepHours} onCommit={(v) => v && set({ sleepHours: v })} />
        <NumberSetting label="Workouts per week" value={g.workoutsPerWeek} onCommit={(v) => v != null && set({ workoutsPerWeek: Math.round(v) })} />
        <NumberSetting label="Exercise min per day" value={g.exerciseMin} onCommit={(v) => v && set({ exerciseMin: Math.round(v) })} />
        <NumberSetting label="Daily steps" value={g.steps} placeholder="Optional" onCommit={(v) => set({ steps: v })} />
      </div>
      <h3 className="mb-1 mt-5 text-sm font-bold">Nutrition targets (optional)</h3>
      <p className="mb-3 text-xs text-text-2">Leave any blank to just track without a target. These are your numbers; Ascend doesn't impose any.</p>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <NumberSetting label="Calories" value={g.calories} placeholder="—" onCommit={(v) => set({ calories: v })} />
        <NumberSetting label="Protein (g)" value={g.proteinG} placeholder="—" onCommit={(v) => set({ proteinG: v })} />
        <NumberSetting label="Carbs (g)" value={g.carbsG} placeholder="—" onCommit={(v) => set({ carbsG: v })} />
        <NumberSetting label="Fat (g)" value={g.fatG} placeholder="—" onCommit={(v) => set({ fatG: v })} />
        <NumberSetting label="Fiber (g)" value={g.fiberG} placeholder="—" onCommit={(v) => set({ fiberG: v })} />
      </div>
      <h3 className="mb-1 mt-5 text-sm font-bold">Water quick-add sizes ({unit})</h3>
      <div className="grid grid-cols-4 gap-2">
        {servings.map((ml, i) => (
          <Input
            key={`${i}-${ml}-${unit}`}
            aria-label={`Quick-add size ${i + 1}`}
            type="number"
            inputMode="decimal"
            min="1"
            defaultValue={mlToDisplay(ml, unit)}
            onBlur={(e) => {
              const n = parseFloat(e.target.value)
              if (!(n > 0)) return
              const next = [...servings]
              next[i] = Math.round(displayToMl(n, unit))
              updateSettings({ waterServingsMl: next })
            }}
          />
        ))}
      </div>
    </Section>
  )
}

/* ---------------- Dashboard ---------------- */
function DashboardSection({ settings }: { settings: Settings }) {
  const [open, setOpen] = useState(false)
  const shown = settings.dashboard.filter((c) => c.visible).length
  return (
    <Section id="dashboard" icon={<LayoutGrid />} title="Dashboard">
      <div className="flex items-center gap-3">
        <Note>
          {shown} of {settings.dashboard.length} cards shown.
        </Note>
        <Button size="sm" className="ml-auto" onClick={() => setOpen(true)}>
          Customize
        </Button>
      </div>
      <CustomizeSheet open={open} onClose={() => setOpen(false)} settings={settings} />
    </Section>
  )
}

/* ---------------- Reminders ---------------- */
const REMINDER_PRESETS: { type: ReminderType; label: string; time: string }[] = [
  { type: 'checkin', label: 'Daily check-in', time: '08:00' },
  { type: 'workout', label: 'Planned workout', time: '17:30' },
  { type: 'water', label: 'Drink some water', time: '14:00' },
  { type: 'meal', label: 'Log your meals', time: '20:00' },
  { type: 'grocery', label: 'Grocery shopping', time: '10:00' },
  { type: 'motivation', label: 'Motivation', time: '07:30' },
  { type: 'review', label: 'Weekly progress review', time: '18:00' },
  { type: 'sleep', label: 'Start winding down', time: '22:00' },
]
const DAY_LABELS = ['S', 'M', 'T', 'W', 'T', 'F', 'S']
const MAX_PER_DAY = 8

function RemindersSection({ settings }: { settings: Settings }) {
  const list = settings.reminders
  const set = (next: Reminder[]) => updateSettings({ reminders: next })
  const patch = (id: string, p: Partial<Reminder>) => set(list.map((r) => (r.id === id ? { ...r, ...p } : r)))
  const busiest = Math.max(0, ...[0, 1, 2, 3, 4, 5, 6].map((d) => list.filter((r) => r.enabled && r.days.includes(d)).length))
  return (
    <Section id="reminders" icon={<Bell />} title="Reminders & notifications">
      <NotificationsPanel reminders={list} />
      <p className="mb-3 mt-4 text-xs text-text-2">
        Pick what to be reminded about, when, and on which days. Add the same type more than once for a different time (e.g. water at 10:00 and
        15:00). A few well-timed nudges work better than many; at most {MAX_PER_DAY} are sent a day.
      </p>
      {busiest > 5 && (
        <p className="mb-3 rounded-lg bg-accent-soft px-3 py-2 text-xs">
          Your busiest day has {busiest} reminders. Fewer tends to feel better{busiest > MAX_PER_DAY ? `, and only the first ${MAX_PER_DAY} will be sent` : ''}.
        </p>
      )}
      {list.length > 0 && (
        <ul className="mb-4 flex flex-col gap-2">
          {list.map((r) => (
            <li key={r.id} className="rounded-lg border border-line bg-bg-2 p-3">
              <div className="flex items-center gap-2">
                <Toggle label={`Enable ${r.label}`} checked={r.enabled} onChange={(v) => patch(r.id, { enabled: v })} />
                <input
                  aria-label="Reminder label"
                  defaultValue={r.label}
                  onBlur={(e) => e.target.value.trim() && patch(r.id, { label: e.target.value.trim() })}
                  className="h-8 min-w-0 flex-1 bg-transparent text-sm font-semibold focus:outline-none"
                />
                <input
                  aria-label="Reminder time"
                  type="time"
                  value={r.time}
                  onChange={(e) => e.target.value && patch(r.id, { time: e.target.value })}
                  className="h-8 rounded-md border border-line bg-card px-2 text-sm"
                />
                <IconButton label="Delete reminder" onClick={() => set(list.filter((x) => x.id !== r.id))}>
                  <Trash2 />
                </IconButton>
              </div>
              <div className="mt-2 flex gap-1 pl-12">
                {DAY_LABELS.map((d, i) => {
                  const on = r.days.includes(i)
                  return (
                    <button
                      key={i}
                      type="button"
                      aria-pressed={on}
                      aria-label={['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i]}
                      onClick={() => patch(r.id, { days: on ? r.days.filter((x) => x !== i) : [...r.days, i].sort() })}
                      className={cx('size-7 rounded-md text-[11px] font-bold', on ? 'bg-accent text-on-accent' : 'bg-track text-text-2')}
                    >
                      {d}
                    </button>
                  )
                })}
              </div>
            </li>
          ))}
        </ul>
      )}
      <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-text-2">Add a reminder</p>
      <div className="flex flex-wrap gap-1.5">
        {REMINDER_PRESETS.map((p) => (
          <button
            key={p.type}
            type="button"
            onClick={() =>
              set([
                ...list,
                { id: uid(), type: p.type, label: p.label, time: p.time, days: p.type === 'review' ? [0] : [0, 1, 2, 3, 4, 5, 6], enabled: true },
              ])
            }
            className="inline-flex items-center gap-1 rounded-full border border-line px-3 py-1.5 text-xs text-text-2 hover:border-accent hover:text-text"
          >
            <Plus className="size-3" /> {p.label}
          </button>
        ))}
      </div>
    </Section>
  )
}

function NotificationsPanel({ reminders }: { reminders: Reminder[] }) {
  const { configured, session } = useAuth()
  const support = pushSupport()
  const [on, setOn] = useState<boolean | null>(null)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState<string | null>(null)

  useEffect(() => {
    currentSubscription().then(async (s) => setOn(Boolean(s && (await db.meta.get('pushEnabled')))))
  }, [])

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true)
    setMsg(null)
    try {
      await fn()
      setMsg(ok)
    } catch (e) {
      setMsg(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-line p-3">
      <div className="flex items-center gap-2">
        <BellRing className="size-4 text-accent-ink" />
        <span className="text-sm font-semibold">Phone notifications</span>
        <span className="ml-auto text-xs text-text-2">{on ? 'On for this device' : 'Off'}</span>
      </div>
      <div className="mt-2 text-xs leading-relaxed text-text-2">
        {support === 'install' ? (
          <p>On iPhone, notifications only work from the home-screen app. Open Ascend from its home-screen icon, then turn them on here.</p>
        ) : support === 'unsupported' ? (
          <p>This browser can’t receive push notifications. On iPhone, use the home-screen app (iOS 16.4 or later).</p>
        ) : support === 'no_key' ? (
          <p>Notifications aren’t configured in this build.</p>
        ) : !configured || !session ? (
          <p>
            Sign in under <b className="text-text">Account & sync</b> first. Reminders are sent from your account, so they arrive even when the app is closed.
          </p>
        ) : (
          <p>Reminders below arrive even when Ascend is closed. Turn this on separately on each device you want them on.</p>
        )}
      </div>
      {support === 'ok' && configured && session && on !== null && (
        <div className="mt-3 flex flex-wrap gap-2">
          {on ? (
            <>
              <Button size="sm" disabled={busy} onClick={() => run(sendTestPush, 'Test sent. It should arrive in a few seconds.')}>
                Send a test
              </Button>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(async () => (await disablePush(), setOn(false)), 'Notifications turned off for this device.')}>
                Turn off
              </Button>
            </>
          ) : (
            <Button size="sm" variant="primary" disabled={busy} onClick={() => run(async () => (await enablePush(reminders), setOn(true)), 'Notifications are on. Try “Send a test”.')}>
              <BellRing /> Turn on notifications
            </Button>
          )}
        </div>
      )}
      {msg && (
        <p role="status" className="mt-2 text-xs">
          {msg}
        </p>
      )}
    </div>
  )
}

/* ---------------- Apple Health ---------------- */
function AppleHealthSection() {
  return (
    <Section id="apple-health" icon={<HeartPulse />} title="Apple Health">
      <AppleHealthPanel />
    </Section>
  )
}

/* ---------------- Account & sync ---------------- */
function AccountSection() {
  const { configured, session, syncing, lastSync, syncError, sync, signOut } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [msg, setMsg] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  if (!configured) {
    return (
      <Section id="account" icon={<Cloud />} title="Account & sync">
        <div className="flex flex-col gap-2 text-sm leading-relaxed text-text-2">
          <p>
            <b className="text-text">Everything is stored privately on this device.</b> No account is needed to use
            Ascend.
          </p>
          <p>
            Sign-in and syncing between phone and computer switch on once a Supabase project is connected (see
            README → “Cloud sync setup”). Your data will then sync to your own private, access-controlled database.
          </p>
        </div>
      </Section>
    )
  }

  const submit = async () => {
    if (!supabase) return
    setBusy(true)
    setMsg(null)
    const res =
      mode === 'signin'
        ? await supabase.auth.signInWithPassword({ email, password })
        : await supabase.auth.signUp({ email, password, options: { emailRedirectTo: window.location.origin } })
    setBusy(false)
    if (res.error) setMsg(res.error.message)
    else if (mode === 'signup' && !res.data.session) setMsg('Check your email to confirm your account, then sign in.')
  }

  return (
    <Section id="account" icon={<Cloud />} title="Account & sync">
      {session ? (
        <div className="flex flex-col gap-3">
          <p className="text-sm">
            Signed in as <b>{session.user.email}</b>
          </p>
          <p className="text-xs text-text-2">
            {syncing ? 'Syncing…' : lastSync ? `Last synced ${format(lastSync, 'MMM d, h:mm a')}` : 'Not synced yet'}
          </p>
          {syncError && <p className="text-xs text-accent-ink">Sync problem: {syncError}</p>}
          <div className="flex gap-2">
            <Button size="sm" onClick={sync} disabled={syncing}>
              Sync now
            </Button>
            <Button size="sm" variant="ghost" onClick={signOut}>
              Sign out
            </Button>
          </div>
        </div>
      ) : (
        <form
          className="flex flex-col gap-3"
          onSubmit={(e) => {
            e.preventDefault()
            submit()
          }}
        >
          <Note>Sign in to back up to the cloud and sync between your phone and computer. Data already on this device is kept and uploaded.</Note>
          <Segmented label="Mode" value={mode} options={[{ value: 'signin', label: 'Sign in' }, { value: 'signup', label: 'Create account' }]} onChange={setMode} />
          <Input type="email" autoComplete="email" placeholder="Email" aria-label="Email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          <Input
            type="password"
            autoComplete={mode === 'signin' ? 'current-password' : 'new-password'}
            placeholder="Password (8+ characters)"
            aria-label="Password"
            minLength={8}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
          {msg && <p className="text-xs text-accent-ink">{msg}</p>}
          <Button type="submit" variant="primary" disabled={busy}>
            {mode === 'signin' ? 'Sign in' : 'Create account'}
          </Button>
        </form>
      )}
    </Section>
  )
}

/* ---------------- Data ---------------- */
function DataSection() {
  const { session } = useAuth()
  const fileRef = useRef<HTMLInputElement>(null)
  const [msg, setMsg] = useState<string | null>(null)

  return (
    <Section id="data" icon={<Database />} title="Your data">
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={async () => downloadBlob(await exportAll(), `ascend-backup-${dayKey()}.json`)}>
          <Download /> Export backup
        </Button>
        <Button size="sm" onClick={() => fileRef.current?.click()}>
          <Upload /> Restore backup
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={async (e) => {
            const f = e.target.files?.[0]
            e.target.value = ''
            if (!f) return
            try {
              const n = await importAll(f)
              setMsg(`Restored ${n} record${n === 1 ? '' : 's'}.`)
            } catch (err) {
              setMsg(err instanceof Error ? err.message : 'Could not read that file.')
            }
          }}
        />
      </div>
      {msg && <p className="mt-2 text-xs text-text-2">{msg}</p>}
      <div className="mt-5 border-t border-line pt-4">
        <h3 className="text-sm font-bold">Delete data</h3>
        <p className="mb-3 mt-1 text-xs text-text-2">Permanent. Export a backup first if you might want it back.</p>
        <div className="flex flex-wrap gap-2">
          {session && supabase && (
            <Button
              size="sm"
              variant="danger"
              onClick={async () => {
                if (prompt('Type DELETE to erase all of your cloud data, including backed-up photos.') !== 'DELETE') return
                try {
                  await deleteAllCloudPhotos()
                } catch (e) {
                  return setMsg(`Could not delete cloud photos: ${e instanceof Error ? e.message : String(e)}`)
                }
                const { error } = await supabase!.rpc('delete_my_data')
                setMsg(error ? error.message : 'Cloud data and photos deleted.')
              }}
            >
              <Trash2 /> Delete cloud data
            </Button>
          )}
          <Button
            size="sm"
            variant="danger"
            onClick={async () => {
              if (prompt('Type DELETE to erase everything stored on this device.') !== 'DELETE') return
              await wipeLocal()
              location.href = '/'
            }}
          >
            <Trash2 /> Delete data on this device
          </Button>
        </div>
      </div>
    </Section>
  )
}

/* ---------------- Privacy ---------------- */
function PrivacySection() {
  return (
    <Section id="privacy" icon={<ShieldCheck />} title="How your data is stored">
      <ul className="flex flex-col gap-2 text-sm leading-relaxed text-text-2">
        <li>
          <b className="text-text">On your device first.</b> Everything you log lives in this browser's / app's private
          storage, protected by your device lock. It works offline.
        </li>
        <li>
          <b className="text-text">Cloud sync is opt-in.</b> If you sign in, records sync over HTTPS to a database where
          row-level security means only your account can read them.
        </li>
        <li>
          <b className="text-text">Photos stay private.</b> Progress photos are re-saved on your device (which strips
          location data) and kept there. When you're signed in they're also backed up to a private storage bucket that
          only your account can open. They are never analysed or shared.
        </li>
        <li>
          <b className="text-text">No ads, no trackers, no selling.</b> Fonts and code are bundled with the app; it
          makes no third-party analytics calls.
        </li>
        <li>
          <b className="text-text">You're in control.</b> Export everything or delete it, on device and in the cloud,
          from the section above.
        </li>
      </ul>
    </Section>
  )
}
