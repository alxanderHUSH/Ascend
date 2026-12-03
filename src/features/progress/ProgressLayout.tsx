import { NavLink, Outlet } from 'react-router-dom'
import { cx } from '../../components/ui'

const TABS = [
  { to: '/progress', label: 'Trends', end: true },
  { to: '/progress/body', label: 'Body' },
  { to: '/progress/photos', label: 'Photos' },
  { to: '/progress/recovery', label: 'Recovery' },
  { to: '/progress/habits', label: 'Habits' },
  { to: '/progress/reports', label: 'Reports' },
]

export function ProgressLayout() {
  return (
    <>
      <nav aria-label="Progress sections" className="-mx-4 mb-5 flex print:hidden gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cx(
                '-mb-px shrink-0 border-b-2 px-3 py-2.5 text-sm font-semibold transition-colors',
                isActive ? 'border-accent text-text' : 'border-transparent text-text-2 hover:text-text',
              )
            }
          >
            {t.label}
          </NavLink>
        ))}
      </nav>
      <Outlet />
    </>
  )
}
