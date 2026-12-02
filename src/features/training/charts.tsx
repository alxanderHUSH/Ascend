import { format } from 'date-fns'
import type { ReactNode } from 'react'
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts'
import { parseDay } from '../../lib/dates'
import { useThemeColors } from '../../lib/training'

/**
 * Thin wrappers over Recharts so every chart shares one look:
 * single accent series, 2px lines, recessive grid, themed tooltip.
 */

export interface Point {
  date: string // yyyy-MM-dd
  value: number
  label?: string // extra tooltip line
}

function TooltipBox({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="rounded-lg border border-line bg-bg-2 px-3 py-2 text-xs shadow-lg">
      <div className="mb-0.5 text-text-2">{title}</div>
      {children}
    </div>
  )
}

export function TrendLine({
  data,
  format: fmt,
  height = 200,
  invert = false,
  name,
}: {
  data: Point[]
  format: (v: number) => string
  height?: number
  invert?: boolean // e.g. pace: lower is better, so draw faster as higher
  name: string
}) {
  const c = useThemeColors()
  return (
    <div style={{ height }} role="img" aria-label={`${name} trend chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid stroke={c.border} strokeOpacity={0.6} vertical={false} />
          <XAxis
            dataKey="date"
            tickFormatter={(d) => format(parseDay(d), 'MMM d')}
            tick={{ fill: c.text2, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            minTickGap={24}
          />
          <YAxis
            reversed={invert}
            tickFormatter={(v) => fmt(v)}
            tick={{ fill: c.text2, fontSize: 11 }}
            axisLine={false}
            tickLine={false}
            width={56}
            domain={['auto', 'auto']}
          />
          <Tooltip
            cursor={{ stroke: c.text2, strokeDasharray: '3 3' }}
            content={({ active, payload }) => {
              const p = active && (payload?.[0]?.payload as Point | undefined)
              if (!p) return null
              return (
                <TooltipBox title={format(parseDay(p.date), 'EEE, MMM d yyyy')}>
                  <div className="font-display font-bold text-text">
                    {name}: {fmt(p.value)}
                  </div>
                  {p.label && <div className="text-text-2">{p.label}</div>}
                </TooltipBox>
              )
            }}
          />
          <Line
            type="monotone"
            dataKey="value"
            stroke={c.accent}
            strokeWidth={2}
            dot={{ r: 4, fill: c.accent, stroke: c.card, strokeWidth: 2 }}
            activeDot={{ r: 6, fill: c.accent, stroke: c.card, strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  )
}

export function Bars({
  data,
  format: fmt,
  height = 180,
  name,
  xFormat = (d: string) => format(parseDay(d), 'MMM d'),
}: {
  data: Point[]
  format: (v: number) => string
  height?: number
  name: string
  xFormat?: (d: string) => string
}) {
  const c = useThemeColors()
  return (
    <div style={{ height }} role="img" aria-label={`${name} bar chart`}>
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }} barCategoryGap="22%">
          <CartesianGrid stroke={c.border} strokeOpacity={0.6} vertical={false} />
          <XAxis dataKey="date" tickFormatter={xFormat} tick={{ fill: c.text2, fontSize: 11 }} axisLine={false} tickLine={false} minTickGap={12} />
          <YAxis tickFormatter={(v) => fmt(v)} tick={{ fill: c.text2, fontSize: 11 }} axisLine={false} tickLine={false} width={48} allowDecimals={false} />
          <Tooltip
            cursor={{ fill: c.track, opacity: 0.5 }}
            content={({ active, payload }) => {
              const p = active && (payload?.[0]?.payload as Point | undefined)
              if (!p) return null
              return (
                <TooltipBox title={p.label ?? xFormat(p.date)}>
                  <div className="font-display font-bold text-text">
                    {name}: {fmt(p.value)}
                  </div>
                </TooltipBox>
              )
            }}
          />
          <Bar dataKey="value" fill={c.accent} radius={[4, 4, 0, 0]} isAnimationActive={false} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  )
}
