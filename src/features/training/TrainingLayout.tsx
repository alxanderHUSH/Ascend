import { NavLink, Outlet } from 'react-router-dom'
import { cx } from '../../components/ui'

const TABS = [
  { to: '/training', label: 'Overview', end: true },
  { to: '/training/routines', label: 'Routines' },
  { to: '/training/library', label: 'Exercises' },
  { to: '/training/cardio', label: 'Cardio' },
  { to: '/training/history', label: 'History' },
]

export function TrainingLayout() {
  return (
    <>
      <nav aria-label="Training sections" className="-mx-4 mb-5 flex gap-1 overflow-x-auto border-b border-line px-4 sm:mx-0 sm:px-0">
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
