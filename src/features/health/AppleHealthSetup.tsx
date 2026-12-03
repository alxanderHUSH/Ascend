import { format, formatDistanceToNow } from 'date-fns'
import { useLiveQuery } from 'dexie-react-hooks'
import { Check, Copy, KeyRound, RefreshCw, Unplug } from 'lucide-react'
import { useCallback, useEffect, useState } from 'react'
import { Button, cx, Note } from '../../components/ui'
import { useAuth } from '../../lib/auth'
import { db } from '../../lib/db'
import { supabase } from '../../lib/supabase'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string | undefined
const PUBLISHABLE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined
export const INGEST_URL = `${SUPABASE_URL ?? ''}/rest/v1/rpc/ingest_health`

/** The fields the Shortcut sends, in the order the setup guide adds them. */
export const SHORTCUT_FIELDS: { key: string; type: 'Text' | 'Number'; what: string }[] = [
  { key: 'token', type: 'Text', what: 'your connection code' },
  { key: 'day', type: 'Text', what: 'the Formatted Date (yyyy-MM-dd)' },
  { key: 'steps', type: 'Number', what: 'Steps total' },
  { key: 'active_kcal', type: 'Number', what: 'Active Energy total' },
  { key: 'exercise_min', type: 'Number', what: 'Exercise Minutes total' },
  { key: 'resting_hr', type: 'Number', what: 'Resting Heart Rate' },
  { key: 'hrv_ms', type: 'Number', what: 'Heart Rate Variability average' },
  { key: 'sleep_hours', type: 'Number', what: 'hours asleep last night (optional)' },
]

interface TokenRow {
  created_at: string
  last_used_at: string | null
}

function CopyRow({ label, value, mono = true }: { label: string; value: string; mono?: boolean }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="rounded-lg border border-line bg-bg px-3 py-2">
      <div className="flex items-center gap-2">
        <span className="text-[11px] font-semibold uppercase tracking-wide text-text-2">{label}</span>
        <button
          type="button"
          onClick={async () => {
            try {
              await navigator.clipboard.writeText(value)
              setCopied(true)
              setTimeout(() => setCopied(false), 1500)
            } catch {
              /* Clipboard blocked: the value is selectable below. */
            }
          }}
          className="ml-auto inline-flex items-center gap-1 text-xs font-semibold text-accent-ink"
          aria-label={`Copy ${label}`}
        >
          {copied ? <Check className="size-3.5" /> : <Copy className="size-3.5" />} {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div className={cx('mt-1 select-all break-all text-sm', mono && 'font-mono text-[13px]')}>{value}</div>
    </div>
  )
}

/** Profile → Apple Health: create the Shortcut connection code and show the values the Shortcut needs. */
export function AppleHealthPanel() {
  const { configured, session, sync, syncing } = useAuth()
  const [row, setRow] = useState<TokenRow | null | undefined>(undefined)
  const [code, setCode] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const latest = useLiveQuery(() => db.healthDaily.orderBy('updatedAt').last(), [])

  const load = useCallback(async () => {
    if (!supabase || !session) return setRow(null)
    const { data, error } = await supabase.from('health_tokens').select('created_at,last_used_at').maybeSingle()
    if (error) {
      setError(
        /health_tokens|schema cache|does not exist/i.test(error.message)
          ? 'The Apple Health database update hasn’t been run yet. Run supabase/migrations/0002_health_shortcut.sql in the Supabase SQL editor.'
          : error.message,
      )
      return setRow(null)
    }
    setRow(data)
  }, [session])

  useEffect(() => {
    load()
  }, [load])

  if (!configured || !session) {
    return (
      <Note>
        Apple Health connects through an iPhone Shortcut that sends each day’s totals to your Ascend account.{' '}
        <b className="text-text">Sign in under Account &amp; sync first</b>, then come back here to create your connection code.
      </Note>
    )
  }

  const create = async () => {
    if (row && !confirm('Create a new code? The old one stops working, so you’ll need to paste the new one into your Shortcut.')) return
    setBusy(true)
    setError(null)
    const { data, error } = await supabase!.rpc('create_health_token')
    setBusy(false)
    if (error) return setError(/create_health_token|schema cache/i.test(error.message) ? 'Run the Apple Health database update (0002_health_shortcut.sql) in Supabase first.' : error.message)
    setCode(data as string)
    load()
  }

  const revoke = async () => {
    if (!confirm('Disconnect Apple Health? Your Shortcut stops working. Data already imported is kept.')) return
    setBusy(true)
    const { error } = await supabase!.rpc('revoke_health_token')
    setBusy(false)
    if (error) return setError(error.message)
    setCode(null)
    load()
  }

  const connected = Boolean(row)
  const lastUsed = row?.last_used_at ? new Date(row.last_used_at) : null

  return (
    <div className="flex flex-col gap-4">
      <div>
        <div className="flex items-center gap-2">
          <span className={cx('size-2 rounded-full', lastUsed ? 'bg-good' : connected ? 'bg-accent' : 'bg-text-2/50')} />
          <span className="text-sm font-semibold">
            {lastUsed ? 'Connected' : connected ? 'Code created, waiting for your Shortcut' : 'Not connected'}
          </span>
        </div>
        {lastUsed && (
          <p className="mt-1 text-xs text-text-2">
            Last data received {formatDistanceToNow(lastUsed, { addSuffix: true })}
            {latest ? ` · latest day on this device: ${format(new Date(`${latest.date}T12:00`), 'MMM d')}` : ''}
          </p>
        )}
      </div>

      {code && (
        <div className="rounded-xl border-2 border-accent p-3">
          <p className="mb-2 text-sm font-semibold">Your connection code (shown once)</p>
          <CopyRow label="Connection code" value={code} />
          <p className="mt-2 text-xs text-text-2">
            Paste it into the Shortcut’s <b>token</b> field now. Treat it like a password: anyone with it can add Health numbers to your account
            (but can’t read anything). Lost it? Just create a new one.
          </p>
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        <Button variant={connected ? 'secondary' : 'primary'} onClick={create} disabled={busy}>
          <KeyRound /> {connected ? 'Create new code' : 'Create connection code'}
        </Button>
        {connected && (
          <>
            <Button onClick={() => sync()} disabled={syncing}>
              <RefreshCw className={cx(syncing && 'animate-spin')} /> Fetch latest
            </Button>
            <Button variant="ghost" onClick={revoke} disabled={busy}>
              <Unplug /> Disconnect
            </Button>
          </>
        )}
      </div>
      {error && (
        <p role="alert" className="text-sm text-accent-ink">
          {error}
        </p>
      )}

      <details className="rounded-xl border border-line p-3">
        <summary className="cursor-pointer text-sm font-semibold">Values for the Shortcut</summary>
        <div className="mt-3 flex flex-col gap-2">
          <CopyRow label="URL" value={INGEST_URL} />
          <CopyRow label="Header name" value="apikey" />
          <CopyRow label="Header value" value={PUBLISHABLE_KEY ?? ''} />
          <div className="rounded-lg border border-line bg-bg px-3 py-2 text-xs">
            <p className="mb-1 font-semibold uppercase tracking-wide text-text-2">Request body (JSON) fields</p>
            <ul className="flex flex-col gap-0.5">
              {SHORTCUT_FIELDS.map((f) => (
                <li key={f.key}>
                  <code className="font-mono font-semibold">{f.key}</code> <span className="text-text-2">({f.type}) = {f.what}</span>
                </li>
              ))}
            </ul>
          </div>
          <p className="text-xs text-text-2">
            The header value is Ascend’s public app key, not a secret. Only your connection code identifies you.
          </p>
        </div>
      </details>

      <p className="text-xs leading-relaxed text-text-2">
        Ascend only stores what your Shortcut sends: daily steps, active energy, exercise minutes, resting heart rate, HRV and (if you add it) sleep, each marked
        “Apple Health”. You choose what the Shortcut can read in iPhone Settings → Privacy &amp; Security → Health → Shortcuts.
      </p>
    </div>
  )
}
