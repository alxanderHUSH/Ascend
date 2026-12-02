import type { VolumeUnit } from './types'

/** Storage is always metric (ml, kg, km). These convert for display/input only. */
export const ML_PER_OZ = 29.5735

export const mlToDisplay = (ml: number, unit: VolumeUnit) =>
  unit === 'oz' ? Math.round(ml / ML_PER_OZ) : Math.round(ml)

export const displayToMl = (v: number, unit: VolumeUnit) => (unit === 'oz' ? v * ML_PER_OZ : v)

export const formatVolume = (ml: number, unit: VolumeUnit) =>
  `${mlToDisplay(ml, unit).toLocaleString()} ${unit}`

export const KG_PER_LB = 0.45359237
export const KM_PER_MI = 1.609344

export const formatHours = (h: number) => {
  const whole = Math.floor(h)
  const min = Math.round((h - whole) * 60)
  return min ? `${whole}h ${min}m` : `${whole}h`
}
