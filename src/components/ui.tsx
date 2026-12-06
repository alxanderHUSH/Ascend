import { X } from 'lucide-react'
import { createPortal } from 'react-dom'
import { useEffect, useId, type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode } from 'react'
import type { DataSource } from '../lib/types'

export const cx = (...c: (string | false | null | undefined)[]) => c.filter(Boolean).join(' ')

/* ---------- Card ---------- */
export function Card({
  children,
  className,
  as: Tag = 'section',
  hero = false,
}: {
  children: ReactNode
  className?: string
  as?: 'section' | 'div'
  /** Featured card with a soft accent glow (e.g. today's workout). */
  hero?: boolean
}) {
  return (
    <Tag className={cx('rounded-[22px] p-4 sm:p-5 animate-rise', hero ? 'surface-hero' : 'surface', className)}>{children}</Tag>
  )
}

export function CardHeader({
  icon,
  title,
  action,
  meta,
}: {
  icon?: ReactNode
  title: string
  action?: ReactNode
  meta?: ReactNode
}) {
  return (
    <div className="mb-3.5 flex items-center gap-2.5">
      {icon && (
        <span className="inline-flex size-8 shrink-0 items-center justify-center rounded-[10px] bg-accent-soft text-accent-ink [&_svg]:size-4">{icon}</span>
      )}
      <h2 className="font-display text-[15px] font-bold tracking-tight">{title}</h2>
      {meta && <span className="text-xs text-text-2">{meta}</span>}
      <div className="ml-auto flex items-center gap-1">{action}</div>
    </div>
  )
}

/* ---------- Buttons ---------- */
type BtnVariant = 'primary' | 'secondary' | 'ghost' | 'danger'
export function Button({
  variant = 'secondary',
  size = 'md',
  className,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: BtnVariant; size?: 'sm' | 'md' }) {
  return (
    <button
      type="button"
      {...props}
      className={cx(
        'inline-flex items-center justify-center gap-1.5 rounded-full font-semibold transition-[background-color,border-color,color,box-shadow,transform] active:scale-[0.98] disabled:opacity-40 disabled:pointer-events-none [&_svg]:size-4',
        size === 'sm' ? 'h-8 px-3.5 text-xs' : 'h-11 px-5 text-sm',
        variant === 'primary' && 'glow bg-accent text-on-accent hover:bg-accent-2',
        variant === 'secondary' && 'border border-line bg-card-top text-text hover:border-accent/50',
        variant === 'ghost' && 'text-text-2 hover:text-text hover:bg-bg-2',
        variant === 'danger' && 'border border-red-500/40 text-red-600 hover:bg-red-500/10 [[data-theme=midnight]_&]:text-red-400',
        className,
      )}
    />
  )
}

export function IconButton({
  label,
  className,
  children,
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      {...props}
      className={cx(
        'inline-flex size-9 items-center justify-center rounded-full text-text-2 transition-colors hover:bg-bg-2 hover:text-text disabled:pointer-events-none disabled:opacity-30 [&_svg]:size-[18px]',
        className,
      )}
    >
      {children}
    </button>
  )
}

/* ---------- Form fields ---------- */
export function Field({
  label,
  hint,
  children,
}: {
  label: string
  hint?: ReactNode
  children: (id: string) => ReactNode
}) {
  const id = useId()
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="label-caps">
        {label}
      </label>
      {children(id)}
      {hint && <p className="text-xs text-text-2">{hint}</p>}
    </div>
  )
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return (
    <input
      {...props}
      className={cx(
        'h-11 w-full rounded-xl border border-line bg-bg-2 px-3.5 text-sm text-text placeholder:text-text-2/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25',
        className,
      )}
    />
  )
}

export function TextArea({ className, ...props }: React.TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return (
    <textarea
      {...props}
      className={cx(
        'min-h-24 w-full rounded-xl border border-line bg-bg-2 px-3.5 py-2.5 text-sm leading-relaxed text-text placeholder:text-text-2/60 focus:border-accent focus:outline-none focus:ring-2 focus:ring-accent/25',
        className,
      )}
    />
  )
}

export function Segmented<T extends string | number>({
  value,
  options,
  onChange,
  label,
}: {
  value: T | null
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex rounded-full border border-line bg-bg-2 p-1">
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={value === o.value}
          onClick={() => onChange(o.value)}
          className={cx(
            'h-8 flex-1 rounded-full px-2.5 text-xs font-semibold transition-colors',
            value === o.value ? 'bg-accent text-on-accent shadow-[0_0_18px_-4px_var(--accent)]' : 'text-text-2 hover:text-text',
          )}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx(
        'relative h-6 w-10 shrink-0 rounded-full transition-colors',
        checked ? 'bg-accent' : 'bg-track',
      )}
    >
      <span
        className={cx(
          'absolute top-0.5 size-5 rounded-full bg-white shadow transition-transform',
          checked ? 'translate-x-[18px]' : 'translate-x-0.5',
        )}
      />
    </button>
  )
}

/* ---------- Sheet: bottom sheet on mobile, centred dialog on desktop ---------- */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
}: {
  open: boolean
  onClose: () => void
  title: string
  children: ReactNode
  footer?: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = prev
    }
  }, [open, onClose])
  if (!open) return null
  // Portalled to <body> so a parent with a transform/animation (e.g. an animating card) can't trap
  // the fixed overlay underneath the sticky header.
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center sm:items-center sm:p-6">
      <div className="absolute inset-0 bg-[var(--overlay)]" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className="animate-sheet relative flex max-h-[90dvh] w-full flex-col rounded-t-[28px] border border-line bg-bg-2 shadow-2xl sm:max-w-lg sm:rounded-[28px]"
      >
        <span aria-hidden="true" className="mx-auto mt-2 h-1 w-9 rounded-full bg-text-2/30 sm:hidden" />
        <div className="flex items-center gap-2 border-b border-line px-5 py-3">
          <h2 className="font-display text-base font-bold">{title}</h2>
          <IconButton label="Close" className="ml-auto -mr-2" onClick={onClose}>
            <X />
          </IconButton>
        </div>
        <div className="flex-1 overflow-y-auto px-5 py-4">{children}</div>
        {footer && <div className="pb-safe border-t border-line px-5 py-3">{footer}</div>}
      </div>
    </div>,
    document.body,
  )
}

/* ---------- Progress ring ---------- */
export function ProgressRing({
  value,
  max,
  size = 112,
  stroke = 10,
  children,
  label,
  color = 'var(--accent)',
}: {
  value: number
  max: number
  size?: number
  stroke?: number
  children?: ReactNode
  label: string
  color?: string
}) {
  const r = (size - stroke) / 2
  const c = 2 * Math.PI * r
  const pct = max > 0 ? Math.min(value / max, 1) : 0
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.round(value)}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--track)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - pct)}
          className="ring-arc"
          style={{ transition: 'stroke-dashoffset 0.6s ease', color, opacity: pct > 0 ? 1 : 0 }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center text-center">{children}</div>
    </div>
  )
}

export function Bar({ value, max, label }: { value: number; max: number; label: string }) {
  const pct = max > 0 ? Math.min(value / max, 1) * 100 : 0
  return (
    <div
      className="h-1.5 w-full overflow-hidden rounded-full bg-track"
      role="progressbar"
      aria-label={label}
      aria-valuenow={Math.round(value)}
      aria-valuemax={max}
    >
      <div className="bar-fill h-full rounded-full bg-accent transition-[width] duration-500" style={{ width: `${pct}%` }} />
    </div>
  )
}

/* ---------- Small pieces ---------- */
export function Stat({ value, unit, label }: { value: ReactNode; unit?: string; label?: string }) {
  return (
    <div>
      <div className="font-display tabular text-[32px] font-extrabold leading-none tracking-tight">
        {value}
        {unit && <span className="ml-1 text-sm font-semibold text-text-2">{unit}</span>}
      </div>
      {label && <div className="mt-1 text-xs text-text-2">{label}</div>}
    </div>
  )
}

export function SourceBadge({ source }: { source: DataSource }) {
  return (
    <span
      className={cx(
        'inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
        source === 'apple_health' ? 'bg-accent-soft text-accent-ink' : 'bg-bg-2 text-text-2',
      )}
    >
      {source === 'apple_health' ? 'Apple Health' : 'Manual'}
    </span>
  )
}

export function Note({ children }: { children: ReactNode }) {
  return <p className="text-sm leading-relaxed text-text-2">{children}</p>
}

export function PageHeader({ title, subtitle, action }: { title: string; subtitle?: ReactNode; action?: ReactNode }) {
  return (
    <header className="mb-6 flex items-end gap-3">
      <div className="min-w-0">
        <h1 className="font-display text-[28px] font-extrabold leading-tight tracking-tight sm:text-3xl">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-text-2">{subtitle}</p>}
      </div>
      {action && <div className="ml-auto shrink-0">{action}</div>}
    </header>
  )
}
