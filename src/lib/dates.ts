import { addDays, format, startOfWeek, subDays } from 'date-fns'

/** Local calendar day key, e.g. "2026-12-02". All day-bucketed records use this. */
export const dayKey = (d: Date = new Date()) => format(d, 'yyyy-MM-dd')

export const parseDay = (key: string) => {
  const [y, m, d] = key.split('-').map(Number)
  return new Date(y, m - 1, d)
}

/** The last `n` day keys ending today, oldest first. */
export const lastNDays = (n: number, end: Date = new Date()) =>
  Array.from({ length: n }, (_, i) => dayKey(subDays(end, n - 1 - i)))

/** Monday-start week containing `d`, as 7 day keys. */
export const weekDays = (d: Date = new Date()) => {
  const start = startOfWeek(d, { weekStartsOn: 1 })
  return Array.from({ length: 7 }, (_, i) => dayKey(addDays(start, i)))
}

export const greeting = (d: Date = new Date()) => {
  const h = d.getHours()
  if (h < 5) return 'Good evening'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}
