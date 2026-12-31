import { Check, RefreshCw } from 'lucide-react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { ExerciseList } from '../../components/ExerciseList'
import { localize, type MealChoice, type MealSlot, type MomentumPlanDayView, type MomentumPlanView } from '../../data/types'
import { formatClock, formatEnergy, formatGrams, formatNumber } from '../../lib/format'
import { calendarParts, formatWeekdayDate } from '../../ui/localized-date'
import { Button, ContentCard } from '../../ui/primitives'
import { monthWeeks, weekdayLabels } from './plan-state'
import { Page, PageHeader } from '../../ui/layout'
import { localizedPath } from '../../router/route-utils'

export function PlanLoadingSkeleton({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <Page name="plan" busyLabel={fa ? 'در حال بارگذاری برنامه' : 'Loading plan'} className="plan-page--loading" data-inventory="PLAN-08">
      <PageHeader title={fa ? 'برنامه' : 'Plan'} />
      <div aria-hidden="true" className="plan-month"><div className="plan-month__grid">{Array.from({ length: 28 }, (_, index) => <span className="plan-month__day plan-skeleton-day" key={index} />)}</div></div>
    </Page>
  )
}

export function PlanErrorState({ locale, onRetry }: { locale: AppLocale; onRetry?: () => void }) {
  const fa = locale === 'fa'
  return (
    <Page name="plan" data-inventory="PLAN-10">
      <ContentCard className="plan-status-card">
        <h1>{fa ? 'برنامه نرسید' : 'Your plan did not load'}</h1>
        <p>{fa ? 'اینترنت را بررسی کن. برنامه‌ات سر جایش است' : 'Check your connection. Your plan is safe'}</p>
        <Button onClick={() => (onRetry ? onRetry() : window.location.reload())}><RefreshCw size={16} />{fa ? 'تلاش دوباره' : 'Try again'}</Button>
      </ContentCard>
    </Page>
  )
}

/** The whole period at once. A tall stroke is a training day; ink is behind you, saffron is today. */
export function PlanMonth({ locale, days, selected, today, onSelect }: {
  locale: AppLocale
  days: MomentumPlanDayView[]
  selected: string
  today: string
  onSelect: (iso: string) => void
}) {
  const fa = locale === 'fa'
  const labels = weekdayLabels(locale)
  const byDate = new Map(days.map((day) => [day.localDate, day]))
  const training = days.filter((day) => day.workout).length
  return (
    <section aria-label={fa ? 'روزهای برنامه' : 'Days of the plan'} className="plan-month">
      <div className="plan-month__grid">
        {labels.map((label) => <span aria-hidden="true" className="plan-month__weekday" key={label}>{fa ? label.charAt(0) : label.slice(0, 2)}</span>)}
        {monthWeeks(days, locale).flat().map((iso) => {
          const day = byDate.get(iso)
          if (!day) return <span aria-hidden="true" key={iso} />
          const { day: number } = calendarParts(iso, locale)
          const kind = day.workout ? localize(day.workout.name, locale) : (fa ? 'استراحت' : 'rest')
          return (
            <button
              aria-current={iso === today ? 'date' : undefined}
              aria-label={`${formatWeekdayDate(iso, locale)}${fa ? '، ' : ', '}${kind}${iso === today ? (fa ? '، امروز' : ', today') : ''}`}
              aria-pressed={iso === selected}
              className={`plan-month__day${day.workout ? ' is-training' : ''}${iso < today ? ' is-past' : ''}`}
              key={iso}
              onClick={() => onSelect(iso)}
              type="button"
            >
              <span>{formatNumber(number, locale, { useGrouping: false })}</span>
              <i aria-hidden="true" />
            </button>
          )
        })}
      </div>
      <p className="plan-month__key"><i aria-hidden="true" />{fa ? `خط بلند یعنی تمرین، ${formatNumber(training, locale)} روز در این دوره` : `A tall line is a training day, ${training} in this period`}</p>
    </section>
  )
}

/** One day in full: what to train and what to eat. Logging happens on Today. */
export function PlanDay({ locale, day, today, preview, onOpenMeal }: {
  locale: AppLocale
  day: MomentumPlanDayView
  today: string
  preview: boolean
  onOpenMeal: (meal: MealSlot, choice: MealChoice) => void
}) {
  const fa = locale === 'fa'
  const { workout } = day
  const isToday = day.localDate === today
  return (
    <section aria-labelledby="plan-day-title" className="plan-day">
      <header className="plan-day__head">
        <h2 id="plan-day-title">{isToday ? (fa ? 'امروز' : 'Today') : formatWeekdayDate(day.localDate, locale)}</h2>
        <p>
          <span>{formatEnergy(day.targets.calories, locale)}</span>
          <span>{formatGrams(day.targets.protein, locale)} {fa ? 'پروتیین' : 'protein'}</span>
        </p>
        {isToday ? <Link className="text-button" href={`${localizedPath(locale, '/app/today')}${preview ? '?preview=1' : ''}`}>{fa ? 'ثبت در صفحه‌ی امروز' : 'Log it on Today'}</Link> : null}
      </header>
      <div className="plan-day__body">
        <section aria-labelledby="plan-day-meals">
          <h3 id="plan-day-meals">{fa ? 'وعده‌ها' : 'Meals'}</h3>
          <ul className="plan-day__meals">
            {day.meals.map((meal) => {
              const choice = meal.options.find((item) => item.id === meal.selectedOptionId) ?? meal.options[0]
              if (!choice) return null
              const name = localize(choice.name, locale)
              return (
                <li key={meal.id}>
                  <button onClick={() => onOpenMeal(meal, choice)} type="button">
                    <bdi dir="ltr">{formatClock(meal.time, locale)}</bdi>
                    <strong>{name}</strong>
                    <small>{formatNumber(choice.nutrition.calories, locale)}</small>
                    <small>{localize(meal.label, locale)}{meal.options.length > 1 ? (fa ? `، ${formatNumber(meal.options.length, locale)} گزینه` : `, ${meal.options.length} choices`) : ''}</small>
                  </button>
                </li>
              )
            })}
          </ul>
        </section>
        <section aria-labelledby="plan-day-workout">
          <h3 id="plan-day-workout">{workout ? localize(workout.name, locale) : (fa ? 'روز استراحت' : 'Rest day')}</h3>
          {workout ? (
            <>
              <p className="plan-day__facts">{[
                fa ? `${formatNumber(workout.durationMinutes, locale)} دقیقه` : `${workout.durationMinutes} min`,
                ...(workout.equipment ?? []).map((item) => localize(item, locale)),
              ].join(fa ? '، ' : ', ')}</p>
              <ExerciseList exercises={workout.exerciseDetails} key={day.localDate} locale={locale} />
            </>
          ) : <p className="plan-day__facts">{fa ? 'تمرینی نداری' : 'No training'}</p>}
        </section>
      </div>
    </section>
  )
}

/** Shown in the last days, when the next month is the question. */
export function NextPeriod({ locale, daysLeft }: { locale: AppLocale; daysLeft: number }) {
  const fa = locale === 'fa'
  return (
    <section className="plan-next">
      <h2>{daysLeft <= 0
        ? (fa ? 'این دوره تمام شد' : 'This period is over')
        : fa ? `${formatNumber(daysLeft, locale)} روز از این دوره مانده` : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left in this period`}</h2>
      <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/build-plan')}>{fa ? 'ساخت برنامه‌ی بعدی' : 'Build the next plan'}</Link>
    </section>
  )
}

export function PlanGroceryView({
  locale,
  plan,
  checkedItems,
  onToggle,
  onShare,
}: {
  locale: AppLocale
  plan: MomentumPlanView
  checkedItems: Set<string>
  onToggle: (key: string) => void
  onShare: () => void
}) {
  const fa = locale === 'fa'
  return (
    <div className="plan-grocery" data-inventory="PLAN-04">
      <div className="plan-grocery__head">
        <p>{fa ? 'مقدارها برای یک نفر است و تیک‌ها روی همین دستگاه می‌مانند' : 'Amounts are for one person, and ticks stay on this device'}</p>
        <Button onClick={onShare} variant="secondary">{fa ? 'فرستادن فهرست' : 'Share list'}</Button>
      </div>
      <div className="plan-grocery__list shopping-grid">
        {plan.shoppingGroups.map((group) => (
          <section key={group.id}>
            <h3>{localize(group.name, locale)}</h3>
            <ul>
              {group.items.map((item, index) => {
                const itemKey = `${group.id}-${index}`
                const checked = checkedItems.has(itemKey)
                return (
                  <li className={checked ? 'is-checked' : ''} key={itemKey}>
                    <button aria-pressed={checked} onClick={() => onToggle(itemKey)} type="button">
                      <span aria-hidden="true" className="plan-check">{checked ? <Check size={13} strokeWidth={3} /> : null}</span>
                      <strong>{localize(item, locale)}</strong>
                    </button>
                  </li>
                )
              })}
            </ul>
          </section>
        ))}
      </div>
    </div>
  )
}
