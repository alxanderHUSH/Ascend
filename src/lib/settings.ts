import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect } from 'react'
import { db, save } from './db'
import type { DashboardCardId, Settings, ThemeChoice, Why } from './types'

export const DASHBOARD_CARDS: { id: DashboardCardId; label: string; description: string }[] = [
  { id: 'workout', label: 'Today’s workout', description: 'Planned or in-progress workout, with a start button' },
  { id: 'rings', label: 'Rings', description: 'Activity, water and habits for today' },
  { id: 'stats', label: 'Live stats', description: 'Energy, heart rate, steps, sleep and more from Apple Health' },
  { id: 'today', label: 'Today', description: 'Daily check-in and highlights from your own logs' },
  { id: 'nutrition', label: 'Nutrition', description: 'Calories and macros logged today' },
  { id: 'water', label: 'Water', description: 'Hydration progress and quick add' },
  { id: 'sleep', label: 'Sleep & recovery', description: "Last night's sleep and how you feel" },
  { id: 'activity', label: 'Activity', description: 'Steps, energy and exercise minutes from Apple Health' },
  { id: 'habits', label: 'Habits', description: "Today's habit checklist" },
  { id: 'consistency', label: 'This week', description: 'Weekly consistency overview' },
  { id: 'reminders', label: 'Reminders', description: 'What is coming up today' },
  { id: 'health', label: 'Apple Health', description: 'Connection status' },
  { id: 'progress', label: 'Progress', description: 'Latest body check-in and progress photos' },
]

export const DEFAULT_SETTINGS: Settings = {
  id: 'me',
  createdAt: 0,
  updatedAt: 0,
  name: '',
  onboarded: false,
  theme: 'midnight',
  units: { weight: 'lb', distance: 'mi', volume: 'oz' },
  goals: {
    waterMl: 2366, // 80 fl oz
    exerciseMin: 30,
    sleepHours: 8,
    workoutsPerWeek: 4,
    steps: null,
    calories: null,
    proteinG: null,
    carbsG: null,
    fatG: null,
    fiberG: null,
  },
  waterServingsMl: [237, 355, 500, 710],
  dashboard: DASHBOARD_CARDS.map((c) => ({ id: c.id, visible: c.id !== 'activity' })),
  layoutVersion: 2,
  reminders: [],
  favoriteExercises: [],
  cardioActivities: [],
}

export const EMPTY_WHY: Why = {
  id: 'me',
  createdAt: 0,
  updatedAt: 0,
  whyStarted: '',
  accomplish: '',
  motivates: '',
  habitsToBuild: '',
  lowMotivation: '',
}

/** Merge stored settings over defaults so newly added fields always exist. */
function withDefaults(s: Settings | undefined): Settings {
  if (!s) return DEFAULT_SETTINGS
  const valid = new Set<string>(DASHBOARD_CARDS.map((c) => c.id))
  // Drop cards that no longer exist (e.g. the removed WHY "Daily focus" card).
  let saved = (s.dashboard ?? []).filter((c) => valid.has(c.id))
  // Redesign (layout 2): hero workout, rings and live stats lead Home. Live stats covers everything the
  // old Activity card showed, so that card is hidden (still available under Customize).
  if ((s.layoutVersion ?? 1) < 2 && saved.length) {
    const lead = (['workout', 'rings', 'stats'] as const).map(
      (id) => saved.find((c) => c.id === id) ?? { id, visible: true },
    )
    saved = [...lead, ...saved.filter((c) => !lead.some((l) => l.id === c.id)).map((c) => (c.id === 'activity' ? { ...c, visible: false } : c))]
  }
  const known = new Set(saved.map((c) => c.id))
  return {
    ...DEFAULT_SETTINGS,
    ...s,
    theme: (s.theme as string) === 'redblack' ? 'midnight' : s.theme,
    layoutVersion: 2,
    units: { ...DEFAULT_SETTINGS.units, ...s.units },
    goals: { ...DEFAULT_SETTINGS.goals, ...s.goals },
    // Newly added cards appear for existing users too: the Today card at the top, others at the end.
    dashboard: [
      ...DEFAULT_SETTINGS.dashboard.filter((c) => c.id === 'today' && !known.has(c.id)),
      ...saved,
      ...DEFAULT_SETTINGS.dashboard.filter((c) => c.id !== 'today' && !known.has(c.id)),
    ],
  }
}

/** Returns `undefined` while loading, then the settings (defaults if never saved). */
export function useSettings(): Settings | undefined {
  return useLiveQuery(async () => withDefaults(await db.settings.get('me')), [])
}

type SettingsPatch = Omit<Partial<Settings>, 'units' | 'goals'> & { units?: Partial<Settings['units']>; goals?: Partial<Settings['goals']> }

/**
 * Saves a change to the settings. Units and goals are merged field by field, and the
 * read-modify-write runs in one transaction, so quick successive changes never undo each other.
 */
export async function updateSettings(patch: SettingsPatch) {
  await db.transaction('rw', db.settings, async () => {
    const current = withDefaults(await db.settings.get('me'))
    await save<Settings>('settings', {
      ...current,
      ...patch,
      units: { ...current.units, ...patch.units },
      goals: { ...current.goals, ...patch.goals },
      id: 'me',
    })
  })
}

export function useWhy(): Why | undefined {
  return useLiveQuery(async () => (await db.why.get('me')) ?? EMPTY_WHY, [])
}

export function resolveTheme(choice: ThemeChoice): 'midnight' | 'bluewhite' {
  if (choice !== 'system') return choice
  return window.matchMedia('(prefers-color-scheme: light)').matches ? 'bluewhite' : 'midnight'
}

/** Keeps <html data-theme> and the browser chrome colour in step with the saved theme. */
export function useApplyTheme(choice: ThemeChoice | undefined) {
  useEffect(() => {
    if (!choice) return
    const apply = () => {
      const t = resolveTheme(choice)
      document.documentElement.dataset.theme = t
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', t === 'midnight' ? '#050607' : '#f5f7fb')
    }
    apply()
    try {
      localStorage.setItem('ascend.theme', choice)
    } catch {
      /* storage blocked: theme still applies for this session */
    }
    const mq = window.matchMedia('(prefers-color-scheme: light)')
    mq.addEventListener('change', apply)
    return () => mq.removeEventListener('change', apply)
  }, [choice])
}
