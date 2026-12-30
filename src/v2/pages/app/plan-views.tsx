import { Check, ChevronLeft, ChevronRight, CircleCheck, Info, RefreshCw } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { localize, type MealChoice, type MealSlot, type MomentumPlanDayView, type MomentumPlanView, type WorkoutBlock } from '../../data/types'
import { formatClock, formatEnergy, formatNumber, formatReps } from '../../lib/format'
import { calendarMonthTitle, calendarParts, formatLocalizedDate } from '../../ui/localized-date'
import { Stage } from '../../components/Stage'
import { Button, ContentCard } from '../../ui/primitives'
import {
  adjacentVisibleDate,
  applyExerciseSubstitutes,
  nextUnplannedDate,
  visibleDatesInWeek,
  weekdayLabels,
  weekIsoDates,
} from './plan-state'
import { Page, PageHeader } from '../../ui/layout'
import { localizedPath } from '../../router/route-utils'
import { Notice } from '../../ui/feedback'

export function PlanLoadingSkeleton({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <Page name="plan" busyLabel={fa ? 'در حال بارگذاری برنامه' : 'Loading plan'} className="plan-page--loading" data-inventory="PLAN-08">
      <PageHeader
        title={fa ? 'برنامه در حال آماده‌شدن برای نمایش است' : 'Loading your plan'}
      />
      <div className="plan-skeleton-tabs" />
      <div className="plan-week">{Array.from({ length: 7 }, (_, index) => <span className="plan-week__day plan-skeleton-day" key={index} />)}</div>
      <div className="plan-skeleton-grid">
        <div className="plan-skeleton-card plan-skeleton-card--wide" />
        <div className="plan-skeleton-card" />
      </div>
      <p className="plan-skeleton-note">{fa ? 'در حال بارگذاری برنامه هفته…' : 'Loading your week…'}</p>
    </Page>
  )
}

export function PlanErrorState({
  locale,
  lastSyncedAt,
  onRetry,
  onViewCached,
}: {
  locale: AppLocale
  lastSyncedAt?: string
  onRetry?: () => void
  onViewCached?: () => void
}) {
  const fa = locale === 'fa'
  return (
    <Page name="plan" data-inventory="PLAN-10">
      <ContentCard className="plan-status-card">
        <h1>{fa ? 'نسخه تازه دریافت نشد' : 'The latest plan could not be loaded'}</h1>
        <p>{fa ? 'آخرین نسخه ذخیره‌شده سالم است. می‌توانی آن را ببینی یا دوباره برای به‌روزرسانی تلاش کنی.' : 'Your last saved version is safe. View it or retry the update.'}</p>
        {lastSyncedAt ? (
          <Notice>
            <CircleCheck size={16} />
            {fa ? `نسخه ذخیره‌شده همچنان در دسترس است · آخرین همگام‌سازی ${lastSyncedAt}` : `Your cached version remains available · last synced ${lastSyncedAt}`}
          </Notice>
        ) : null}
        <div className="plan-status-actions">
          <Button onClick={() => (onRetry ? onRetry() : window.location.reload())}><RefreshCw size={16} />{fa ? 'تلاش دوباره' : 'Try again'}</Button>
          {onViewCached ? <Button onClick={onViewCached} variant="secondary">{fa ? 'بازکردن نسخه ذخیره‌شده' : 'Open cached plan'}</Button> : null}
        </div>
      </ContentCard>
    </Page>
  )
}

export function NextCycleNote({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <div className="plan-next-cycle">
      <h2>{fa ? 'برنامه‌ی دوره‌ی بعد را با نتیجه‌ی همین ماه می‌سازی' : 'You build the next period from how this month went'}</h2>
      <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/build-plan')}>{fa ? 'ساخت برنامه‌ی تازه' : 'Build a new plan'}</Link>
    </div>
  )
}

function PlanDayStrip({
  locale,
  selectedDay,
  days,
  today,
  onSelectDate,
}: {
  locale: AppLocale
  selectedDay: MomentumPlanDayView
  days: MomentumPlanDayView[]
  today: string
  onSelectDate: (iso: string) => void
}) {
  const fa = locale === 'fa'
  const labels = weekdayLabels(locale)
  const weekDates = weekIsoDates(selectedDay.localDate, locale)
  const visibleDates = visibleDatesInWeek(days, selectedDay.localDate, today, locale)
  const byDate = new Map(days.map((day) => [day.localDate, day]))
  const cycleDate = nextUnplannedDate(days)
  const previousDate = adjacentVisibleDate(days, selectedDay.localDate, today, -1, locale)
  const nextDate = adjacentVisibleDate(days, selectedDay.localDate, today, 1, locale)
  const [weekSlide, setWeekSlide] = useState<'next' | 'previous' | null>(null)
  const parts = calendarParts(selectedDay.localDate, locale)
  const nextCycle = selectedDay.localDate === cycleDate

  function openWeek(date: string | null, direction: 'next' | 'previous') {
    if (!date) return
    setWeekSlide(direction)
    onSelectDate(date)
  }

  return (
    <div className="plan-day-picker">
      <p className="sr-only" id="plan-day-hint">{fa ? 'یک روز را انتخاب کن' : 'Choose a day'}</p>
      <div className="plan-week-toolbar">
        <Button aria-label={fa ? 'هفته قبل' : 'Previous week'} disabled={!previousDate} icon={<ChevronLeft className="directional-icon" />} onClick={() => openWeek(previousDate, 'previous')} type="button" variant="ghost" />
        <p className="plan-day-picker__month">{calendarMonthTitle(parts.year, parts.month, locale)}</p>
        <Button aria-label={fa ? 'هفته بعد' : 'Next week'} disabled={!nextDate} icon={<ChevronRight className="directional-icon" />} onClick={() => openWeek(nextDate, 'next')} type="button" variant="ghost" />
      </div>
      <div className="plan-week-viewport">
        <div className={`plan-week-stage${weekSlide ? ` is-${weekSlide}` : ''}`} key={weekDates[0]}>
          <div
            aria-labelledby="plan-day-hint"
            className="plan-week"
            role="group"
            style={{ gridTemplateColumns: `repeat(${Math.max(visibleDates.length, 1)}, minmax(0, 1fr))` }}
          >
            {visibleDates.map((iso) => {
              const day = byDate.get(iso)
              const active = iso === selectedDay.localDate
              const isCycle = iso === cycleDate
              const labelIndex = Math.max(0, weekDates.indexOf(iso))
              const dayNumber = formatNumber(calendarParts(iso, locale).day, locale, { useGrouping: false })
              return (
                <button
                  aria-current={active ? 'date' : undefined}
                  aria-pressed={active}
                  className={`plan-week__day${active ? ' is-active' : ''}${day?.workout ? ' is-workout' : ''}${isCycle ? ' is-next-cycle' : ''}`}
                  key={iso}
                  onClick={() => onSelectDate(iso)}
                  type="button"
                >
                  <span className="plan-week__name">{labels[labelIndex]}</span>
                  <span className="plan-week__date">{dayNumber}</span>
                  <i aria-hidden="true" />
                  <small>{isCycle ? (fa ? 'دوره بعد' : 'Next period') : iso === today ? (fa ? 'امروز' : 'Today') : day?.workout ? (fa ? 'تمرین' : 'Workout') : (fa ? 'بازیابی' : 'Recovery')}</small>
                </button>
              )
            })}
          </div>
        </div>
      </div>
      <p className="plan-day-picker__chosen">
        <span>{fa ? 'روز انتخاب‌شده' : 'Selected day'}</span>
        <strong>{nextCycle ? (fa ? 'دوره بعد' : 'Next period') : formatLocalizedDate(selectedDay.localDate, locale)}</strong>
      </p>
    </div>
  )
}

export function PlanWeekView({
  locale,
  selectedDay,
  days,
  today,
  nextCycle = false,
  onSelectDate,
  onOpenWorkout,
}: {
  locale: AppLocale
  selectedDay: MomentumPlanDayView
  days: MomentumPlanDayView[]
  today: string
  nextCycle?: boolean
  onSelectDate: (iso: string) => void
  onOpenWorkout: () => void
}) {
  const fa = locale === 'fa'
  const todayWorkout = nextCycle ? null : selectedDay.workout
  const viewingToday = !nextCycle && selectedDay.localDate === today
  const weekDetail: ReactNode = nextCycle ? <NextCycleNote locale={locale} /> : (
    <div className="plan-overview-grid">
      <section className="plan-day-training">
        <p>{viewingToday ? (fa ? 'تمرین امروز' : 'Today’s workout') : (fa ? 'تمرین این روز' : 'Workout for this day')}</p>
        {todayWorkout ? (
          <>
            <h2>{localize(todayWorkout.name, locale)}</h2>
            <p>{formatNumber(todayWorkout.exercises, locale)} {fa ? 'حرکت' : 'exercises'} · {formatNumber(todayWorkout.durationMinutes, locale)} {fa ? 'دقیقه' : 'min'}</p>
            <Button onClick={onOpenWorkout}>{fa ? 'دیدن تمرین' : 'View workout'}</Button>
          </>
        ) : (
          <>
            <h2>{fa ? 'روز بازیابی' : 'Recovery day'}</h2>
            <p>{fa ? 'برای این روز تمرین برنامه‌ریزی نشده است.' : 'No workout is scheduled for this day.'}</p>
          </>
        )}
      </section>
      <section className="plan-day-meals">
        <h2 className="sr-only">{fa ? 'وعده‌های همین روز' : 'Meals on this day'}</h2>
        <ul>
          {selectedDay.meals.map((meal) => {
            const option = meal.options.find((item) => item.id === meal.selectedOptionId) ?? meal.options[0]
            if (!option) return null
            return (
              <li key={meal.id}>
                <bdi dir="ltr">{formatClock(meal.time, locale)}</bdi>
                <span><strong>{localize(option.name, locale)}</strong><small>{localize(meal.label, locale)} · {formatEnergy(option.nutrition.calories, locale)}</small></span>
              </li>
            )
          })}
        </ul>
      </section>
    </div>
  )

  return (
    <div className="plan-stack" data-inventory="PLAN-01">
      <PlanDayStrip days={days} locale={locale} onSelectDate={onSelectDate} selectedDay={selectedDay} today={today} />
      {weekDetail}
    </div>
  )
}

export function PlanNutritionView({
  locale,
  selectedDay,
  days,
  today,
  selectedMeals,
  completedSlots,
  savingSlot,
  mutationsLocked,
  isToday,
  onSelectDate,
  onSelectMeal,
  onCompleteMeal,
  onOpenMeal,
}: {
  locale: AppLocale
  selectedDay: MomentumPlanDayView
  days: MomentumPlanDayView[]
  today: string
  selectedMeals: Record<string, string>
  completedSlots: Record<string, boolean>
  savingSlot: string
  mutationsLocked: boolean
  isToday: boolean
  onSelectDate: (iso: string) => void
  onSelectMeal: (slotId: string, optionId: string) => void
  onCompleteMeal: (slotId: string, optionId: string) => void
  onOpenMeal: (meal: MealSlot, choice: MealChoice) => void
}) {
  const fa = locale === 'fa'
  return (
    <div className="plan-stack" data-inventory="PLAN-02">
      <PlanDayStrip days={days} locale={locale} onSelectDate={onSelectDate} selectedDay={selectedDay} today={today} />
      {!isToday ? <Notice live={false}>{fa ? 'این پیش‌نمایش روز آینده است؛ انتخاب و ثبت وعده در همان روز فعال می‌شود.' : 'This is a future-day preview. Selection and completion unlock on that day.'}</Notice> : null}
      <div className="plan-meal-list">
        {selectedDay.meals.map((meal) => {
          const selectedOptionId = selectedMeals[meal.id] ?? meal.selectedOptionId ?? meal.options[0]?.id
          const selectedOption = meal.options.find((option) => option.id === selectedOptionId) ?? meal.options[0]
          const completed = completedSlots[meal.id] || meal.completionStatus === 'completed'
          // A skipped meal is settled for today: its option is locked, as on the server.
          const skipped = !completed && meal.completionStatus === 'skipped'
          return (
            <section className="plan-meal-row" key={meal.id}>
              <div className="plan-meal-row__time"><strong><bdi dir="ltr">{formatClock(meal.time, locale)}</bdi></strong><small>{localize(meal.label, locale)}</small></div>
              <div className="plan-meal-row__body">
                <div className="plan-meal-row__options">
                  {meal.options.map((option) => {
                    const isSelected = option.id === selectedOption.id
                    return (
                      <div className={isSelected ? 'plan-meal-option is-selected' : 'plan-meal-option'} key={option.id}>
                        <button
                          aria-pressed={isSelected}
                          className="plan-meal-option__select"
                          disabled={!isToday || completed || skipped || mutationsLocked || Boolean(savingSlot)}
                          onClick={() => onSelectMeal(meal.id, option.id)}
                          type="button"
                        >
                          <strong>{localize(option.name, locale)}</strong>
                          <small>{formatEnergy(option.nutrition.calories, locale)}</small>
                        </button>
                        {isSelected ? <button aria-label={fa ? `جزییات ${localize(option.name, locale)}` : `${localize(option.name, locale)} details`} className="plan-meal-option__details" onClick={() => onOpenMeal(meal, option)} type="button"><Info size={18} /></button> : null}
                      </div>
                    )
                  })}
                </div>
                {isToday ? (
                  <div className="plan-meal-row__actions">
                    {skipped ? <span>{fa ? 'رد شد' : 'Skipped'}</span> : null}
                    <Button variant="secondary" disabled={completed || mutationsLocked} loading={savingSlot === meal.id} onClick={() => onCompleteMeal(meal.id, selectedOption.id)}><Check size={16} />{completed ? (fa ? 'ثبت شد' : 'Completed') : (fa ? 'ثبت' : 'Complete')}</Button>
                  </div>
                ) : null}
              </div>
            </section>
          )
        })}
      </div>
    </div>
  )
}

export function PlanTrainingView({
  locale,
  selectedDay,
  days,
  today,
  substitutes = {},
  onSelectDate,
  onOpenWorkout,
}: {
  locale: AppLocale
  selectedDay: MomentumPlanDayView
  days: MomentumPlanDayView[]
  today: string
  substitutes?: Record<string, string>
  onSelectDate: (iso: string) => void
  onOpenWorkout: (workout: WorkoutBlock) => void
}) {
  const fa = locale === 'fa'
  const workout = selectedDay.workout ? applyExerciseSubstitutes(selectedDay.workout, substitutes) : null
  const workoutDays = days.filter((day) => day.workout).length
  return (
    <div className="plan-stack" data-inventory="PLAN-03">
      <PlanDayStrip days={days} locale={locale} onSelectDate={onSelectDate} selectedDay={selectedDay} today={today} />
      {workout ? (
        <section className="workout-detail-card">
          <Stage exercises={workout.exerciseDetails} locale={locale}>
            <div className="plan-training-title">
              <h2>{localize(workout.name, locale)}</h2>
              <p>{localize(workout.focus, locale)}</p>
              <p>{[
                intensityLabel(workout.intensity, locale),
                `${formatNumber(workout.durationMinutes, locale)} ${fa ? 'دقیقه' : 'min'}`,
                `${formatNumber(workout.exercises, locale)} ${fa ? 'حرکت' : 'exercises'}`,
              ].join(' · ')}</p>
            </div>
            <div><Button onClick={() => onOpenWorkout(workout)}>{fa ? 'جزییات حرکت‌ها' : 'Exercise details'}</Button></div>
          </Stage>
          <ol className="plan-exercises">{workout.exerciseDetails.map((item) => (
            <li key={item.key}>
              <strong>{localize(item.name, locale)}</strong>
              <ExerciseDose locale={locale} reps={item.reps} restSeconds={item.restSeconds} sets={item.sets} />
            </li>
          ))}</ol>
          {workout.equipment?.length ? <p className="plan-training-note">{fa ? 'تجهیزات: ' : 'Equipment: '}{workout.equipment.map((item) => localize(item, locale)).join(' · ')}</p> : null}
        </section>
      ) : (
        <section className="plan-day-training">
          <h2>{fa ? 'روز استراحت و ریکاوری' : 'Rest and recovery day'}</h2>
          <p>{fa ? 'برای این روز تمرین برنامه‌ریزی نشده است.' : 'No workout is scheduled for this day.'}</p>
        </section>
      )}
      <p className="plan-training-note">{fa ? `${formatNumber(workoutDays, locale)} روز تمرین در این دوره` : `${workoutDays} workout days this period`}</p>
    </div>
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
      <div className="plan-grocery__list">
        <div className="shopping-grid">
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
      <section className="plan-grocery-share">
        <div>
          <h2>{fa ? 'اشتراک‌گذاری فهرست خرید' : 'Share the shopping list'}</h2>
          <p>{fa
            ? 'فهرست را برای کسی بفرست. مقدارها برای یک نفر است. تیک‌ها فقط روی همین دستگاه می‌مانند و به سرور فرستاده نمی‌شوند.'
            : 'Send this list to someone. Quantities cover one person. Checkmarks stay on this device and are not sent to the server.'}</p>
        </div>
        <Button onClick={onShare} variant="secondary">{fa ? 'اشتراک‌گذاری فهرست' : 'Share list'}</Button>
      </section>
    </div>
  )
}

function intensityLabel(value: WorkoutBlock['intensity'], locale: AppLocale) {
  const labels = {
    low: { fa: 'سبک', en: 'Low' },
    moderate: { fa: 'متوسط', en: 'Moderate' },
    high: { fa: 'سنگین', en: 'High' },
  }
  return labels[value][locale]
}

function ExerciseDose({
  sets,
  reps,
  restSeconds,
  locale,
}: {
  sets: number
  reps: string
  restSeconds: number
  locale: AppLocale
}) {
  const fa = locale === 'fa'
  return (
    <span className="metric-run">
      <bdi dir={fa ? 'rtl' : 'ltr'}>{formatNumber(sets, locale)} × {formatReps(reps, locale)}</bdi>
      {restSeconds ? <>{' · '}{fa
        ? <bdi>{formatNumber(restSeconds, locale)} ثانیه استراحت</bdi>
        : <bdi dir="ltr">{formatNumber(restSeconds, locale)}s rest</bdi>}</> : null}
    </span>
  )
}

