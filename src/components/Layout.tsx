import { ClipboardCheck, Cloud, Dumbbell, Home, LineChart, Plus, Salad, UserRound } from 'lucide-react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { useSettings } from '../lib/settings'
import { useQuickAdd } from './QuickAdd'
import { cx } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/training', label: 'Training', icon: Dumbbell },
  { to: '/nutrition', label: 'Nutrition', icon: Salad },
  { to: '/progress', label: 'Progress', icon: LineChart },
]

export function Logo({ size = 28 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true">
      <rect width="32" height="32" rx="8" fill="var(--accent)" />
      <rect x="7" y="17" width="4.5" height="8" rx="1.5" fill="var(--on-accent)" opacity=".55" />
      <rect x="13.75" y="12" width="4.5" height="13" rx="1.5" fill="var(--on-accent)" opacity=".8" />
      <rect x="20.5" y="7" width="4.5" height="18" rx="1.5" fill="var(--on-accent)" />
    </svg>
  )
}

/** Round initial (or a person glyph) that opens Profile & settings. */
export function Avatar({ size = 36 }: { size?: number }) {
  const settings = useSettings()
  const initial = settings?.name.trim().charAt(0).toUpperCase()
  return (
    <Link
      to="/profile"
      aria-label="Profile & settings"
      title="Profile & settings"
      style={{ width: size, height: size }}
      className="glow inline-flex shrink-0 items-center justify-center rounded-full bg-accent-soft font-display text-sm font-extrabold text-accent-ink"
    >
      {initial || <UserRound className="size-[18px]" />}
    </Link>
  )
}

export function AppLayout() {
  const { configured, session, syncing } = useAuth()
  const quick = useQuickAdd()
  const navItem = (active: boolean) =>
    cx(
      'flex flex-col items-center justify-center gap-1 text-[10px] font-semibold transition-colors',
      active ? 'text-accent-ink' : 'text-text-2 hover:text-text',
    )

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-64 shrink-0 flex-col border-r border-line bg-bg-2/60 px-4 py-6 print:hidden lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-2.5 px-2">
          <Logo />
          <span className="font-display text-lg font-extrabold tracking-tight">Ascend</span>
        </Link>
        <button
          type="button"
          onClick={quick.open}
          className="glow mb-6 flex h-11 items-center justify-center gap-2 rounded-full bg-accent text-sm font-semibold text-on-accent hover:bg-accent-2"
        >
          <Plus className="size-[18px]" /> Quick log
        </button>
        <nav className="flex flex-col gap-1" aria-label="Primary">
          {[...NAV, { to: '/checkin', label: 'Daily check-in', icon: ClipboardCheck, end: false }, { to: '/profile', label: 'Profile', icon: UserRound, end: false }].map(
            ({ to, label, icon: Icon, end }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cx(
                    'flex h-11 items-center gap-3 rounded-xl px-3 text-sm font-semibold transition-colors',
                    isActive ? 'surface text-text [&_svg]:text-accent-ink' : 'text-text-2 hover:bg-card hover:text-text',
                  )
                }
              >
                <Icon className="size-[18px]" />
                {label}
              </NavLink>
            ),
          )}
        </nav>
        <p className="mt-auto flex items-center gap-1.5 px-3 text-[11px] text-text-2">
          <Cloud className="size-3" />
          {!configured ? 'Stored on this device' : session ? (syncing ? 'Syncing…' : 'Cloud sync on') : 'Signed out · on-device'}
        </p>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="pt-safe sticky top-0 z-30 bg-bg/80 backdrop-blur-xl print:hidden lg:hidden">
          <div className="flex h-14 items-center gap-2.5 px-4">
            <Link to="/" className="flex items-center gap-2" aria-label="Ascend home">
              <Logo size={26} />
              <span className="font-display text-base font-extrabold tracking-tight">Ascend</span>
            </Link>
            <div className="ml-auto flex items-center gap-2">
              <Link
                to="/checkin"
                aria-label="Daily check-in"
                title="Daily check-in"
                className="surface inline-flex size-9 items-center justify-center rounded-full text-text-2 hover:text-text [&_svg]:size-[17px]"
              >
                <ClipboardCheck />
              </Link>
              <Avatar />
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-32 pt-4 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom bar: floating, with the quick-log button in the middle */}
      <nav aria-label="Primary" className="pb-safe fixed inset-x-0 bottom-0 z-30 px-3 print:hidden lg:hidden">
        <div className="surface mb-2 grid h-[68px] grid-cols-5 items-center rounded-[28px] bg-bg-2/85 backdrop-blur-xl">
          {NAV.slice(0, 2).map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => navItem(isActive)}>
              <Icon className="size-[22px]" />
              {label}
            </NavLink>
          ))}
          <div className="flex justify-center">
            <button
              type="button"
              onClick={quick.open}
              aria-label="Quick log"
              className="glow -mt-1 inline-flex size-14 items-center justify-center rounded-full bg-accent text-on-accent transition-transform active:scale-95"
            >
              <Plus className="size-7" strokeWidth={2.4} />
            </button>
          </div>
          {NAV.slice(2).map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} className={({ isActive }) => navItem(isActive)}>
              <Icon className="size-[22px]" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>
      {quick.element}
    </div>
  )
}
