import type { AppLocale } from '../../../platform/i18n/catalog'
import { formatEnergy, formatNumber } from '../../lib/format'
import { Strokes } from '../../ui/Strokes'
import { strokesFor } from '../../ui/stroke-items'
import type { OrbitRing } from './orbit-rings'

const GLASS_ML = 250

/** The day counted: meals, water, training and energy, each as a word and its strokes. */
export function TodaySum({
  locale,
  meals,
  workout,
  water,
  calories,
}: {
  locale: AppLocale
  meals: OrbitRing
  workout: OrbitRing
  water: OrbitRing
  calories: { logged: number; target: number }
}) {
  const fa = locale === 'fa'
  const unknown = fa ? 'نامشخص' : 'Not known yet'
  const litres = (ml: number) => formatNumber(ml / 1000, locale, { maximumFractionDigits: 1 })
  const rows = [
    {
      key: 'meals',
      label: fa ? 'وعده‌ها' : 'Meals',
      value: meals.kind === 'value'
        ? (fa ? `${formatNumber(meals.done, locale)} از ${formatNumber(meals.target, locale)} وعده` : `${formatNumber(meals.done, locale)} of ${formatNumber(meals.target, locale)} meals`)
        : unknown,
      strokes: meals.kind === 'value' ? strokesFor(meals.done, meals.target) : [],
    },
    {
      key: 'workout',
      label: fa ? 'تمرین' : 'Workout',
      value: workout.kind === 'rest'
        ? (fa ? 'روز استراحت' : 'Rest day')
        : workout.kind === 'unknown'
          ? unknown
          : workout.done >= 1
            ? (fa ? 'انجام شد' : 'Done')
            : workout.done > 0
              ? (fa ? 'در حال انجام' : 'In progress')
              : (fa ? 'هنوز شروع نشده' : 'Not started'),
      strokes: workout.kind === 'value' ? strokesFor(Math.floor(workout.done), 1) : [],
    },
    {
      key: 'water',
      label: fa ? 'آب' : 'Water',
      value: water.kind === 'value'
        ? (fa ? `${litres(water.done)} از ${litres(water.target)} لیتر` : `${litres(water.done)} of ${litres(water.target)} L`)
        : (fa ? 'هدفی در برنامه نیست' : 'No target in the plan'),
      strokes: water.kind === 'value' ? strokesFor(Math.round(water.done / GLASS_ML), Math.min(16, Math.round(water.target / GLASS_ML))) : [],
    },
    {
      key: 'energy',
      label: fa ? 'انرژی' : 'Energy',
      value: fa
        ? `${formatNumber(calories.logged, locale)} از ${formatEnergy(calories.target, locale)}`
        : `${formatNumber(calories.logged, locale)} of ${formatEnergy(calories.target, locale)}`,
      strokes: calories.target > 0 ? strokesFor(Math.min(10, Math.round((calories.logged / calories.target) * 10)), 10) : [],
    },
  ]

  return (
    <div aria-label={fa ? 'امروز در یک نگاه' : 'Today at a glance'} role="group">
      <dl className="today-sum">
        {rows.map((row) => (
          <div key={row.key}>
            <dt>{row.label}</dt>
            <dd>{row.value}<Strokes items={row.strokes} size="sm" /></dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
