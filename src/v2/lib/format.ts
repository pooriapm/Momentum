import type { AppLocale } from '../../platform/i18n/catalog'

export function formatNumber(value: number, locale: AppLocale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', options).format(value)
}

export function formatClock(time: string, locale: AppLocale) {
  const match = /^(\d{1,2}):(\d{2})$/.exec(time)
  if (!match) return time
  const hour = formatNumber(Number(match[1]), locale, { minimumIntegerDigits: 2, useGrouping: false })
  const minute = formatNumber(Number(match[2]), locale, { minimumIntegerDigits: 2, useGrouping: false })
  return `${hour}:${minute}`
}

/** Keeps set notation readable. Persian rewrites plain counts, per-side reps, and minute markers. */
export function formatReps(reps: string, locale: AppLocale) {
  if (locale !== 'fa') return reps
  const side = /^(\d+)\s*\/\s*side$/i.exec(reps)
  if (side) return `${formatNumber(Number(side[1]), locale)} هر طرف`
  const minutes = /^(\d+)\s*min$/i.exec(reps)
  if (minutes) return `${formatNumber(Number(minutes[1]), locale)} دقیقه`
  if (/^\d+$/.test(reps)) return formatNumber(Number(reps), locale)
  return reps.replace(/\d+/g, (digits) => formatNumber(Number(digits), locale))
}

/** What one exercise asks for, in words: sets, reps or time, and the rest after each set. */
export function formatDose(exercise: { sets: number; reps: string; rest: number }, locale: AppLocale) {
  const fa = locale === 'fa'
  const rest = exercise.rest ? (fa ? `، ${formatNumber(exercise.rest, locale)} ثانیه استراحت` : `, ${exercise.rest}s rest`) : ''
  const reps = `${formatReps(exercise.reps, locale)}${fa && /^\d+(\s*[-–]\s*\d+)?$/.test(exercise.reps) ? ' تکرار' : ''}`
  if (exercise.sets === 1) return `${reps}${rest}`
  return fa ? `${formatNumber(exercise.sets, locale)} ست، هر ست ${reps}${rest}` : `${exercise.sets} × ${reps}${rest}`
}

export function directionFor(locale: AppLocale) {
  return locale === 'fa' ? 'rtl' : 'ltr'
}

/** A 0–100 value as a percentage in the locale's own sign: ۸۲٪ in Persian, 82% in English. */
export function formatPercent(value: number, locale: AppLocale, options?: Intl.NumberFormatOptions) {
  return new Intl.NumberFormat(locale === 'fa' ? 'fa-IR' : 'en-US', { style: 'percent', maximumFractionDigits: 0, ...options }).format(value / 100)
}

/** Energy with its unit in the reader's language: ۶۲۰ کالری, 620 kcal. */
export function formatEnergy(kcal: number, locale: AppLocale) {
  return `${formatNumber(Math.round(kcal), locale)} ${locale === 'fa' ? 'کالری' : 'kcal'}`
}

/** A weight in grams: ۴۸ گرم, 48 g. */
export function formatGrams(grams: number, locale: AppLocale) {
  return `${formatNumber(Math.round(grams), locale)} ${locale === 'fa' ? 'گرم' : 'g'}`
}

const UNIT_LABELS: Record<string, { fa: string; en: string }> = {
  g: { fa: 'گرم', en: 'g' },
  ml: { fa: 'میلی‌لیتر', en: 'ml' },
  piece: { fa: 'عدد', en: 'pcs' },
  tbsp: { fa: 'قاشق غذاخوری', en: 'tbsp' },
  tsp: { fa: 'قاشق چای‌خوری', en: 'tsp' },
  cup: { fa: 'پیمانه', en: 'cup' },
  slice: { fa: 'برش', en: 'slices' },
  serving: { fa: 'سهم', en: 'servings' },
}

/** A cooking unit in the reader's language: گرم, g. */
export function unitLabel(unit: string, locale: AppLocale) {
  return UNIT_LABELS[unit]?.[locale] ?? unit
}
