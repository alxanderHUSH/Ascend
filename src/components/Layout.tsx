import { Cloud, Dumbbell, Home, LineChart, MessageCircle, Salad, Sparkles, UserRound } from 'lucide-react'
import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '../lib/auth'
import { CoachSheet } from './CoachSheet'
import { cx, IconButton } from './ui'

const NAV = [
  { to: '/', label: 'Home', icon: Home, end: true },
  { to: '/training', label: 'Training', icon: Dumbbell },
  { to: '/nutrition', label: 'Nutrition', icon: Salad },
  { to: '/progress', label: 'Progress', icon: LineChart },
  { to: '/profile', label: 'Profile', icon: UserRound },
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

export function AppLayout() {
  const [coachOpen, setCoachOpen] = useState(false)
  const { configured, session, syncing } = useAuth()

  return (
    <div className="min-h-dvh lg:flex">
      {/* Desktop sidebar */}
      <aside className="sticky top-0 hidden h-dvh w-60 shrink-0 flex-col border-r border-line bg-bg-2 px-3 py-5 lg:flex">
        <Link to="/" className="mb-8 flex items-center gap-2.5 px-3">
          <Logo />
          <span className="font-display text-lg font-extrabold tracking-tight">Ascend</span>
        </Link>
        <nav className="flex flex-col gap-1" aria-label="Primary">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors',
                  isActive ? 'bg-accent-soft text-accent' : 'text-text-2 hover:bg-card hover:text-text',
                )
              }
            >
              <Icon className="size-[18px]" />
              {label}
            </NavLink>
          ))}
          <NavLink
            to="/why"
            className={({ isActive }) =>
              cx(
                'mt-4 flex h-10 items-center gap-3 rounded-lg px-3 text-sm font-semibold transition-colors',
                isActive ? 'bg-accent-soft text-accent' : 'text-text-2 hover:bg-card hover:text-text',
              )
            }
          >
            <Sparkles className="size-[18px]" />
            My WHY
          </NavLink>
        </nav>
        <div className="mt-auto flex flex-col gap-2">
          <button
            type="button"
            onClick={() => setCoachOpen(true)}
            className="flex h-11 items-center gap-3 rounded-lg border border-line bg-card px-3 text-sm font-semibold hover:border-accent/60"
          >
            <MessageCircle className="size-[18px] text-accent" />
            AI Coach
          </button>
          <p className="flex items-center gap-1.5 px-3 text-[11px] text-text-2">
            <Cloud className="size-3" />
            {!configured ? 'Stored on this device' : session ? (syncing ? 'Syncing…' : 'Cloud sync on') : 'Signed out · on-device'}
          </p>
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile top bar */}
        <header className="pt-safe sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur lg:hidden">
          <div className="flex h-14 items-center gap-2.5 px-4">
            <Link to="/" className="flex items-center gap-2" aria-label="Ascend home">
              <Logo size={26} />
              <span className="font-display text-base font-extrabold tracking-tight">Ascend</span>
            </Link>
            <div className="ml-auto flex items-center">
              <Link
                to="/why"
                aria-label="My WHY"
                title="My WHY"
                className="inline-flex size-9 items-center justify-center rounded-lg text-text-2 hover:text-text"
              >
                <Sparkles className="size-[18px]" />
              </Link>
              <IconButton label="Open AI Coach" onClick={() => setCoachOpen(true)}>
                <MessageCircle />
              </IconButton>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-28 pt-5 sm:px-6 lg:px-10 lg:pb-12 lg:pt-8">
          <Outlet />
        </main>
      </div>

      {/* Mobile bottom nav */}
      <nav
        aria-label="Primary"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur lg:hidden"
      >
        <div className="grid h-16 grid-cols-5">
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              className={({ isActive }) =>
                cx(
                  'flex flex-col items-center justify-center gap-1 text-[11px] font-semibold transition-colors',
                  isActive ? 'text-accent' : 'text-text-2',
                )
              }
            >
              <Icon className="size-5" />
              {label}
            </NavLink>
          ))}
        </div>
      </nav>

      <CoachSheet open={coachOpen} onClose={() => setCoachOpen(false)} />
    </div>
  )
}
