import type { AppLocale } from '../../../platform/i18n/catalog'
import { localize, type MomentumPlanView, type WeeklyProgressPoint } from '../../data/types'
import { formatNumber, formatPercent } from '../../lib/format'
import { kilogramsToPounds, roundMeasurement } from '../../settings/measurement-system'
import { Strokes } from '../../ui/Strokes'
import { strokesFor } from '../../ui/stroke-items'
import { compareWeeks } from './progress-state'

function deltaText(value: number | null, locale: AppLocale) {
  if (value === null) return ''
  if (value === 0) return locale === 'fa' ? 'بدون تغییر' : 'No change'
  const amount = formatPercent(Math.abs(value), locale)
  if (locale === 'fa') return value > 0 ? `${amount} بیشتر از هفته قبل` : `${amount} کمتر از هفته قبل`
  return `${amount} ${value > 0 ? 'up on' : 'down on'} the week before`
}

/** Each week as it was lived: one stroke per meal, one tall stroke per workout. */
export function WeekStrokes({ locale, series }: { locale: AppLocale; series: WeeklyProgressPoint[] }) {
  const fa = locale === 'fa'
  const rows = compareWeeks(series)
  return (
    <div className="week-strokes">
      <ol>
        {rows.map((row) => (
          <li className={row.partial ? 'is-partial' : ''} key={row.week}>
            <span className="week-strokes__name">{fa ? `هفته ${formatNumber(row.week, locale)}` : `Week ${row.week}`}{row.partial ? (fa ? ' · ناقص' : ' · partial') : ''}</span>
            <strong>{formatPercent(row.adherence, locale)}</strong>
            <div aria-hidden="true" className="week-strokes__line">
              <Strokes items={strokesFor(row.mealsCompleted, row.mealsPlanned)} />
              <Strokes items={strokesFor(row.workoutsCompleted, row.workoutsPlanned).map((item) => ({ ...item, tall: true }))} />
            </div>
            <small>{row.partial ? (fa ? 'این هفته هنوز باز است' : 'This week is still open') : deltaText(row.adherenceDelta, locale)}</small>
          </li>
        ))}
      </ol>
      <p>{fa ? 'هر خط کوتاه یک وعده است و هر خط بلند یک تمرین.' : 'Each short stroke is a meal, each tall one a workout.'}</p>
    </div>
  )
}

/** The logged weight as one line. It runs in reading order, like the month. */
export function WeightChart({ locale, plan }: { locale: AppLocale; plan: MomentumPlanView }) {
  const fa = locale === 'fa'
  const usesUs = plan.displayUnitSystem === 'us_customary'
  const unit = usesUs ? (fa ? 'پوند' : 'lb') : (fa ? 'کیلوگرم' : 'kg')
  const history = plan.progress.weightHistory?.length
    ? plan.progress.weightHistory
    : [...plan.progress.recentCheckIns].reverse().flatMap((item) => item.weight == null ? [] : [{ date: item.date, weightKg: item.weight }])
  const display = (kg: number) => roundMeasurement(usesUs ? kilogramsToPounds(kg) : kg)
  if (history.length < 2) {
    return <p className="weight-chart__empty">{fa ? 'با دو بار ثبت وزن، خط روند همین‌جا کشیده می‌شود.' : 'Log your weight twice and the line will draw itself here.'}</p>
  }
  const values = history.map((point) => display(point.weightKg))
  const goals = [display(plan.progress.startWeight), display(plan.progress.targetWeight)]
  const low = Math.min(...values)
  const high = Math.max(...values)
  const pad = Math.max((high - low) * .25, .35)
  const span = high - low + pad * 2
  const x = (index: number) => {
    const ratio = index / (values.length - 1) * 100
    return fa ? 100 - ratio : ratio
  }
  const y = (value: number) => (1 - (value - low + pad) / span) * 100
  const line = values.map((value, index) => `${x(index)},${y(value)}`).join(' ')
  const target = y(goals[1]!)
  const lastValue = values.at(-1)!
  return (
    <figure className="weight-chart">
      <div className="weight-chart__plot">
        <svg aria-hidden="true" preserveAspectRatio="none" viewBox="0 0 100 100">
          {target >= 0 && target <= 100 ? <line className="weight-chart__target" x1="0" x2="100" y1={target} y2={target} /> : null}
          <polyline points={line} />
        </svg>
        <i aria-hidden="true" style={{ left: `${x(values.length - 1)}%`, top: `${y(lastValue)}%` }} />
      </div>
      <figcaption>
        <span>{fa ? 'شروع' : 'Start'} {formatNumber(goals[0]!, locale)} {unit}</span>
        <span>{fa ? 'هدف' : 'Target'} {formatNumber(goals[1]!, locale)} {unit}</span>
        <span>{localize(history.at(-1)!.date, locale)} {formatNumber(lastValue, locale)} {unit}</span>
      </figcaption>
    </figure>
  )
}
