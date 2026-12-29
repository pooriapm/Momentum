import { AlertOctagon, Check, TriangleAlert, WifiOff } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { saveDailyCheckIn } from '../../checkins/repository'
import { eventContext, trackProductEvent } from '../../analytics/events'
import type { CheckInSafety } from '../../checkins/contracts'
import { CheckInSheet, MealDetailSheet, LazyOverlay } from '../../components/LazyOverlay'
import { WorkoutLogger } from '../../components/WorkoutLogger'
import { completeMeal, currentLocalDate, logMealSelection, skipMeal, undoMeal } from '../../data/repository'
import { localize, type MealChoice, type MealSlot, type MomentumPlanView } from '../../data/types'
import { formatClock, formatEnergy, formatGrams, formatNumber, formatPercent } from '../../lib/format'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { localizedPath } from '../../router/route-utils'
import { Button } from '../../ui/primitives'
import { EmptyPlanState } from './EmptyPlanState'
import { RecoveryValue } from './RecoveryValue'
import { EatingOutCard, WaterCard } from './DailyExtras'
import { mealsRing, waterRing, workoutRing } from './orbit-rings'
import { TodaySum } from './TodaySum'
import { MemberFeatureLock } from './MemberFeatureLock'
import { deriveMembershipStatus } from './me-state'
import { hasMemberFeatures } from '../../entitlement'
import { GenerationWait } from './GenerationWait'
import { useGenerationWait } from './use-generation-wait'
import {
  completedMealCount,
  deriveTodaySurface,
  formatLastSync,
  mealIsSettled,
  mealStatus,
  periodPosition,
  type MealStatus,
  readStoredLastSync,
  writeStoredLastSync,
  type TodaySurface,
  type WorkoutRunStatus,
} from './today-state'
import { Page } from '../../ui/layout'
import { formatWeekdayDate } from '../../ui/localized-date'
import { Notice } from '../../ui/feedback'
import { MonthLine } from '../../ui/Strokes'
import { Stage } from '../../components/Stage'
import '../../../styles/today.css'

/** What the stage shows on a rest day: the walk the plan suggests. */
const REST_WALK = { exerciseId: 'brisk-walk', name: { fa: 'پیاده‌روی تند', en: 'Brisk walk' } }

function currentTimeInZone(timezone?: string) {
  try {
    return new Intl.DateTimeFormat('en-GB', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone: timezone,
    }).format(new Date())
  } catch {
    return new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hour12: false }).format(new Date())
  }
}

function intensityLabel(value: string, locale: AppLocale) {
  const labels: Record<string, { fa: string; en: string }> = {
    low: { fa: 'سبک', en: 'Low' },
    moderate: { fa: 'متوسط', en: 'Moderate' },
    high: { fa: 'سنگین', en: 'High' },
  }
  return labels[value]?.[locale] ?? value
}

function selectedOption(meal: MealSlot, selectedMeals: Record<string, string>) {
  return meal.options.find((option) => option.id === (selectedMeals[meal.id] ?? meal.selectedOptionId)) ?? meal.options[0]
}

function retryKey(
  attempts: Record<string, { signature: string; idempotencyKey: string }>,
  key: string,
  signature: string,
) {
  const existing = attempts[key]
  if (existing?.signature === signature) return existing.idempotencyKey
  const idempotencyKey = crypto.randomUUID()
  attempts[key] = { signature, idempotencyKey }
  return idempotencyKey
}

export function TodayPage({
  locale,
  plan,
  preview,
  surface,
  lastSyncedAt,
  loadError = false,
  loading = false,
  preparing = false,
  onRetry,
}: {
  locale: AppLocale
  plan: MomentumPlanView | null
  preview: boolean
  surface?: TodaySurface
  lastSyncedAt?: string
  loadError?: boolean
  loading?: boolean
  preparing?: boolean
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const queryClient = useQueryClient()
  const online = useOnlineStatus()
  const wait = useGenerationWait(locale, Boolean(plan), !preview)
  const fa = locale === 'fa'
  const [selectedMeals, setSelectedMeals] = useState<Record<string, string>>({})
  const [mealOverrides, setMealOverrides] = useState<Record<string, MealStatus>>({})
  const [savingSlot, setSavingSlot] = useState('')
  const [mealError, setMealError] = useState('')
  const [substituteNotice, setSubstituteNotice] = useState('')
  const [swapLocked, setSwapLocked] = useState(false)
  const canSwapMeals = hasMemberFeatures(deriveMembershipStatus(plan), preview)
  const [checkInOpen, setCheckInOpen] = useState(false)
  const [checkInJustSaved, setCheckInJustSaved] = useState(false)
  const checkInSaved = checkInJustSaved || Boolean(plan?.checkInToday)
  const [safety, setSafety] = useState<CheckInSafety | null>(null)
  const [workoutStatus, setWorkoutStatus] = useState<WorkoutRunStatus>('idle')
  const [workoutKnown, setWorkoutKnown] = useState(false)
  const [waterMl, setWaterMl] = useState<number | null>(null)
  const [mealDetail, setMealDetail] = useState<{ choice: MealChoice; label: string } | null>(null)
  const mutationAttempts = useRef<Record<string, { signature: string; idempotencyKey: string }>>({})
  const dailyCheckInAttempt = useRef<{ signature: string; idempotencyKey: string } | null>(null)
  const planViewTracked = useRef(false)
  const workoutTracked = useRef(false)
  const today = currentLocalDate(plan?.timezone)

  useEffect(() => {
    if (online && plan) writeStoredLastSync()
  }, [online, plan])

  useEffect(() => {
    if (preview || !online || !plan || planViewTracked.current) return
    planViewTracked.current = true
    trackProductEvent({ ...eventContext(locale, plan.progress.productRegion), event_name: 'plan_viewed', surface: 'today', action_kind: 'plan', outcome: 'viewed' })
  }, [locale, online, plan, preview])

  const derived = deriveTodaySurface({
    plan,
    online: preview ? (surface === 'offline' ? false : online) : online,
    today,
    safetyLevel: safety?.level ?? (surface === 'safety' ? 'urgent' : plan?.checkInToday?.safetyLevel ?? null),
    mealOverrides,
    workoutStatus,
    loadError: loadError || surface === 'load-error',
    preparing: preparing || surface === 'preparing',
  })
  const view = surface ?? derived
  const syncedAt = lastSyncedAt ?? readStoredLastSync()
  const mutationsLocked = view === 'offline' || view === 'stale' || view === 'load-error' || (!preview && !online)
  // A safety answer pauses training for the day; eating, drinking and checking in again stay open.
  const workoutLocked = mutationsLocked || view === 'safety'

  if (!preview && wait.session) {
    return (
      <GenerationWait
        failure={wait.session.failure}
        hasPriorPlan={Boolean(plan) || wait.session.hasPriorPlan}
        locale={locale}
        onRetry={() => wait.retry()}
        onTimeout={() => wait.markTimeout()}
        online={online}
        phase={wait.session.phase}
        startedAt={wait.session.startedAt}
      />
    )
  }
  if (loading && !plan) return <TodayLoadingSkeleton locale={locale} />
  if (view === 'preparing') return <GenerationWait locale={locale} onRetry={onRetry} online={online} />
  if (view === 'load-error' && !plan) {
    return (
      <Page name="today">
        <section className="today-load-error" role="alert">
          <h1>{fa ? 'برنامه امروز دریافت نشد' : 'Today’s plan could not be loaded'}</h1>
          <p>{fa ? 'حسابت حذف نشده است. اتصال را بررسی کن و دوباره تلاش کن.' : 'Your account is safe. Check the connection and try again.'}</p>
          <Button onClick={() => (onRetry ? onRetry() : window.location.reload())}>{fa ? 'تلاش دوباره' : 'Try again'}</Button>
        </section>
      </Page>
    )
  }
  if (view === 'no-plan' || !plan) return <EmptyPlanState locale={locale} />

  const currentTime = currentTimeInZone(plan.timezone)
  const orderedMeals = [...plan.meals].sort((left, right) => left.time.localeCompare(right.time))
  // Eaten and skipped meals are both behind the user; the next meal is the first one still planned.
  const incompleteMeals = orderedMeals.filter((meal) => !mealIsSettled(meal, mealOverrides))
  const allMealsCompleted = orderedMeals.length > 0 && incompleteMeals.length === 0
  const nextMeal = incompleteMeals.find((meal) => meal.time !== '—' && meal.time >= currentTime)
    ?? incompleteMeals[0]
    ?? null
  const nextChoice = nextMeal ? selectedOption(nextMeal, selectedMeals) : null
  const listedMeals = orderedMeals.filter((meal) => meal.id !== nextMeal?.id)
  const restDay = !plan.workout

  // The dashboard is cached for a while; without this a return to Today would show the old total.
  function rememberWater(loggedMl: number) {
    queryClient.setQueriesData<{ plan: MomentumPlanView | null }>({ queryKey: ['active-plan'] }, (current) =>
      current?.plan?.water ? { ...current, plan: { ...current.plan, water: { ...current.plan.water, loggedMl } } } : current)
  }

  async function selectMeal(slotId: string, optionId: string) {
    if (mutationsLocked || savingSlot) return
    const meal = plan!.meals.find((item) => item.id === slotId)
    if (!meal || mealIsSettled(meal, mealOverrides)) return
    if (!canSwapMeals) {
      setSwapLocked(optionId !== (meal.selectedOptionId ?? meal.options[0]?.id))
      return
    }
    const previous = selectedMeals[slotId]
    setSelectedMeals((current) => ({ ...current, [slotId]: optionId }))
    setMealError('')
    setSubstituteNotice(optionId === (meal.selectedOptionId ?? meal.options[0]?.id)
      ? ''
      : (fa ? 'جایگزینی ذخیره شد. برنامه ماه جاری عوض نمی‌شود.' : 'Substitution saved. This month’s plan is unchanged.'))
    if (preview) return
    setSavingSlot(slotId)
    try {
      const attempt = `select:${slotId}`
      const idempotencyKey = retryKey(mutationAttempts.current, attempt, `${plan!.localDate ?? today}:${slotId}:${optionId}`)
      await logMealSelection(plan!.localDate ?? today, slotId, optionId, idempotencyKey)
      delete mutationAttempts.current[attempt]
      await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
    } catch {
      setSelectedMeals((current) => {
        const next = { ...current }
        if (previous) next[slotId] = previous
        else delete next[slotId]
        return next
      })
      setSubstituteNotice('')
      setMealError(fa ? 'انتخاب غذا ذخیره نشد؛ دوباره تلاش کن.' : 'The meal choice was not saved. Try again.')
    } finally {
      setSavingSlot('')
    }
  }

  async function markComplete(slotId: string, optionId: string) {
    if (mutationsLocked) return
    setSavingSlot(slotId)
    setMealError('')
    try {
      if (!preview) {
        const attempt = `complete:${slotId}`
        const idempotencyKey = retryKey(mutationAttempts.current, attempt, `${plan!.localDate ?? today}:${slotId}:${optionId}`)
        await completeMeal(plan!.localDate ?? today, slotId, optionId, idempotencyKey)
        trackProductEvent({ ...eventContext(locale, plan?.progress.productRegion), event_name: 'meaningful_action_completed', surface: 'today', action_kind: 'meal', outcome: 'completed' })
        delete mutationAttempts.current[attempt]
      }
      setMealOverrides((current) => ({ ...current, [slotId]: 'completed' }))
      if (!preview) await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
    } catch {
      setMealError(fa ? 'ثبت وعده انجام نشد؛ دوباره تلاش کن.' : 'The meal could not be completed. Try again.')
    } finally {
      setSavingSlot('')
    }
  }

  async function markSkipped(slotId: string, optionId: string) {
    if (mutationsLocked) return
    setSavingSlot(slotId)
    setMealError('')
    try {
      if (!preview) {
        const attempt = `skip:${slotId}`
        const idempotencyKey = retryKey(mutationAttempts.current, attempt, `${plan!.localDate ?? today}:${slotId}:${optionId}`)
        await skipMeal(plan!.localDate ?? today, slotId, optionId, idempotencyKey)
        delete mutationAttempts.current[attempt]
      }
      setMealOverrides((current) => ({ ...current, [slotId]: 'skipped' }))
      if (!preview) await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
    } catch {
      setMealError(fa ? 'رد کردن وعده ثبت نشد؛ دوباره تلاش کن.' : 'The meal could not be skipped. Try again.')
    } finally {
      setSavingSlot('')
    }
  }

  async function revertMeal(slotId: string) {
    if (mutationsLocked) return
    const meal = plan!.meals.find((item) => item.id === slotId)
    const optionId = meal ? selectedOption(meal, selectedMeals)?.id : undefined
    const previous = meal ? mealStatus(meal, mealOverrides) : 'completed'
    setMealOverrides((current) => ({ ...current, [slotId]: 'planned' }))
    setMealError('')
    if (preview || !optionId) return
    setSavingSlot(slotId)
    try {
      const attempt = `undo:${slotId}`
      const idempotencyKey = retryKey(mutationAttempts.current, attempt, `${plan!.localDate ?? today}:${slotId}:${optionId}`)
      await undoMeal(plan!.localDate ?? today, slotId, optionId, idempotencyKey)
      delete mutationAttempts.current[attempt]
      await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
    } catch {
      setMealOverrides((current) => ({ ...current, [slotId]: previous }))
      setMealError(fa ? 'برگرداندن ثبت انجام نشد؛ دوباره تلاش کن.' : 'The meal could not be undone. Try again.')
    } finally {
      setSavingSlot('')
    }
  }

  const nextAction = nextActionCopy({
    view,
    locale,
    restDay,
    nextMeal,
    nextChoice,
    workoutName: plan.workout ? localize(plan.workout.name, locale) : '',
    workoutSummary: plan.workout ? `${formatNumber(plan.workout.durationMinutes, locale)} ${fa ? 'دقیقه' : 'min'} · ${formatNumber(plan.workout.exercises, locale)} ${fa ? 'حرکت' : 'exercises'}` : '',
    allMealsCompleted,
  })

  const period = periodPosition(plan, today)
  const todayName = formatWeekdayDate(plan.localDate ?? today, locale)

  return (
    <Page name="today">
      <header className="day-head">
        {period ? (
          <h1 className="day-head__title">
            <span>{fa ? 'روز' : 'Day'}</span>{' '}
            <span className="day-head__number">{formatNumber(period.day, locale)}</span>{' '}
            <span className="day-head__of">{fa ? `از ${formatNumber(period.days, locale)}` : `of ${period.days}`}</span>
          </h1>
        ) : <h1 className="day-head__date">{todayName}</h1>}
        <div className="day-head__aside">
          {period ? <p className="day-head__when">{todayName}</p> : null}
          <p>{localize(plan.adjustmentReason, locale)}</p>
        </div>
        {period ? (
          <MonthLine
            className="day-head__month"
            day={period.day}
            days={period.days}
            label={fa ? `روز ${formatNumber(period.day, locale)} از ${formatNumber(period.days, locale)} دوره` : `Day ${period.day} of ${period.days} in this period`}
            trainingDays={period.trainingDays}
          />
        ) : null}
      </header>

      {view === 'load-error' ? (
        <Notice tone="warning" className="today-banner">
          <TriangleAlert size={16} />
          <span>{fa ? 'تازه‌سازی انجام نشد. برنامه و مقدارهای واردشده حفظ شده‌اند؛ ثبت تا تازه‌سازی دوباره غیرفعال است.' : 'Refresh failed. Your plan and entered values are kept; saving is disabled until the plan refreshes.'}</span>
          <Button onClick={onRetry} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button>
        </Notice>
      ) : null}
      {view === 'offline' ? (
        <Notice className="today-banner">
          <WifiOff size={16} />
          <span>{fa ? `آفلاین هستی. آخرین همگام‌سازی: ${formatLastSync(syncedAt, locale)}. تا برگشت اتصال ثبت غیرفعال است و هیچ داده سلامتی روی دستگاه صف نمی‌شود.` : `You’re offline. Last synced ${formatLastSync(syncedAt, locale)}. Saving is disabled until you reconnect, and no health data is queued on this device.`}</span>
        </Notice>
      ) : null}
      {view === 'stale' ? (
        <Notice tone="warning" className="today-banner">
          <TriangleAlert size={16} />
          <span>{fa ? 'این نسخه ممکن است تازه نباشد. ثبت تمرین و وعده تا همگام‌سازی دوباره غیرفعال است. برنامه ذخیره‌شده حذف نشده است.' : 'This copy may be out of date. Logging is disabled until the plan refreshes. The stored plan was not deleted.'}</span>
        </Notice>
      ) : null}
      {view === 'safety' ? (
        <Notice tone="error" className="today-banner">
          <AlertOctagon size={16} />
          <span>{fa ? 'تمرین امروز متوقف شده است. هیچ فشاری برای حفظ تداوم نیست. اگر علامت شدید یا ناگهانی است کمک فوری بگیر.' : 'Today’s workout is paused. There is no pressure to keep a streak. Seek urgent help if symptoms are severe or sudden.'}</span>
        </Notice>
      ) : null}
      {checkInJustSaved ? (
        <Notice tone="success" className="today-banner">
          {fa ? 'چک‌این ذخیره شد' : 'Check-in saved'}
        </Notice>
      ) : null}

      <Stage className="today-stage" exercises={plan.workout ? plan.workout.exerciseDetails : [REST_WALK]} locale={locale}>
        <div className="today-now">
          <p className="today-now__label">{view === 'completed' ? (fa ? 'روز کامل' : 'Day complete') : view === 'rest' ? (fa ? 'بدون فشار' : 'No pressure') : fa ? 'قدم بعدی' : 'Next action'}</p>
          <h2>{nextAction.title}</h2>
          {nextAction.body ? <p>{nextAction.body}</p> : null}
        </div>
        <div className="today-now__actions">
          {view === 'safety' ? (
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/safety')}>{nextAction.action}</Link>
          ) : (
            <Button disabled={view === 'stale'} onClick={() => document.getElementById(nextAction.targetId)?.scrollIntoView({ behavior: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' })}>
              {nextAction.action}
            </Button>
          )}
          <Button className="today-checkin-quiet" disabled={mutationsLocked} onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setCheckInOpen(true) }} variant="ghost">
            {checkInSaved ? (fa ? 'چک‌این ثبت شد' : 'Check-in saved') : (fa ? 'چک‌این روزانه' : 'Daily check-in')}
          </Button>
        </div>
      </Stage>

      <TodaySum
        calories={{ logged: plan.progress.loggedCalories, target: plan.targets.calories }}
        locale={locale}
        meals={mealsRing(completedMealCount(plan.meals, mealOverrides), plan.meals.length)}
        water={waterRing(plan.water, waterMl ?? plan.water?.loggedMl ?? null)}
        workout={workoutRing(Boolean(plan.workout), workoutStatus, preview || workoutKnown)}
      />

      <div className="today-columns">
        <section aria-labelledby="today-meals-title" className="today-timeline" id="today-meal">
          <h2 id="today-meals-title">{allMealsCompleted ? (fa ? 'همه وعده‌ها ثبت شدند' : 'All meals logged') : (fa ? 'وعده‌های امروز' : 'Today’s meals')}</h2>

          {nextMeal && nextChoice ? (
            <article className="next-meal">
              <p className="next-meal__when">
                <span>{t('app.nextMeal')}</span>
                <span>{localize(nextMeal.label, locale)}</span>
                <bdi dir="ltr">{formatClock(nextMeal.time, locale)}</bdi>
              </p>
              <h3>{localize(nextChoice.name, locale)}</h3>
              <p className="next-meal__facts">
                <span>{formatEnergy(nextChoice.nutrition.calories, locale)}</span>
                <span>{formatGrams(nextChoice.nutrition.protein, locale)} {t('app.protein')}</span>
                <span>{formatNumber(nextChoice.cookingMinutes, locale)} {fa ? 'دقیقه' : 'min'}</span>
              </p>
              {nextMeal.options.length > 1 ? (
                <div className="meal-option-strip">
                  {nextMeal.options.map((option) => (
                    <button
                      aria-pressed={option.id === nextChoice.id}
                      className={option.id === nextChoice.id ? 'is-selected' : ''}
                      disabled={mutationsLocked || Boolean(savingSlot)}
                      key={option.id}
                      onClick={() => void selectMeal(nextMeal.id, option.id)}
                      type="button"
                    >
                      <strong>{localize(option.name, locale)}</strong>
                      <small>{formatEnergy(option.nutrition.calories, locale)}</small>
                    </button>
                  ))}
                </div>
              ) : null}
              {swapLocked ? <MemberFeatureLock compact feature="meal-swaps" locale={locale} /> : null}
              {substituteNotice ? <Notice tone="success">{substituteNotice}</Notice> : null}
              {mealError ? <Notice tone="error">{mealError}</Notice> : null}
              <div className="next-meal__actions">
                <Button disabled={mutationsLocked} loading={savingSlot === nextMeal.id} onClick={() => void markComplete(nextMeal.id, nextChoice.id)}>
                  <Check size={18} />{t('app.complete')}
                </Button>
                <Button onClick={() => setMealDetail({ choice: nextChoice, label: localize(nextMeal.label, locale) })} variant="secondary">{fa ? 'جزییات' : 'Details'}</Button>
                <button className="text-button" disabled={mutationsLocked || Boolean(savingSlot)} onClick={() => void markSkipped(nextMeal.id, nextChoice.id)} type="button">{fa ? 'رد کردن وعده' : 'Skip meal'}</button>
              </div>
            </article>
          ) : null}
          {listedMeals.length > 0 ? (
            <ul className="today-timeline-list">
              {listedMeals.map((meal) => {
                const status = mealStatus(meal, mealOverrides)
                const choice = selectedOption(meal, selectedMeals)
                const label = localize(meal.label, locale)
                return (
                  <li className={`today-meal-row${status === 'completed' ? ' is-complete' : status === 'skipped' ? ' is-skipped' : ''}`} key={meal.id}>
                    <span className="today-meal-row__time"><bdi dir="ltr">{formatClock(meal.time, locale)}</bdi></span>
                    <div>
                      <h3>{choice ? localize(choice.name, locale) : label}</h3>
                      <p>{label}{status === 'completed' ? ` · ${fa ? 'ثبت شد' : 'Logged'}` : status === 'skipped' ? ` · ${fa ? 'رد شد' : 'Skipped'}` : choice ? ` · ${formatEnergy(choice.nutrition.calories, locale)}` : ''}</p>
                    </div>
                    {status === 'planned' ? (
                      <div className="today-meal-row__actions">
                        <button aria-label={fa ? `رد کردن ${label}` : `Skip ${label}`} className="text-button" disabled={mutationsLocked || Boolean(savingSlot) || !choice} onClick={() => choice && void markSkipped(meal.id, choice.id)} type="button">{fa ? 'رد' : 'Skip'}</button>
                        <Button aria-label={fa ? `ثبت ${label}` : `Log ${label}`} disabled={mutationsLocked || Boolean(savingSlot) || !choice} icon={<Check />} loading={savingSlot === meal.id} onClick={() => choice && void markComplete(meal.id, choice.id)} variant="secondary" />
                      </div>
                    ) : (
                      <button className="text-button" disabled={mutationsLocked || savingSlot === meal.id} onClick={() => void revertMeal(meal.id)} type="button">{fa ? 'برگرداندن ثبت' : 'Undo log'}</button>
                    )}
                  </li>
                )
              })}
            </ul>
          ) : null}
        </section>

        <aside className="today-side">
          <WaterCard locale={locale} locked={mutationsLocked} onLoggedChange={setWaterMl} onSaved={rememberWater} plan={plan} preview={preview} />
          {plan.workout ? (
            <section className="today-workout" id="today-workout">
              <h2>{t('app.training')}</h2>
              <p className="today-workout__name">{localize(plan.workout.name, locale)}</p>
              <p>{formatNumber(plan.workout.exercises, locale)} {fa ? 'حرکت' : 'exercises'} · {formatNumber(plan.workout.durationMinutes, locale)} {fa ? 'دقیقه' : 'min'} · {intensityLabel(plan.workout.intensity, locale)}</p>
              <WorkoutLogger
                enabled={!workoutLocked}
                locale={locale}
                localDate={plan.localDate ?? today}
                onStatusChange={(status, known) => {
                  setWorkoutStatus(status)
                  setWorkoutKnown(known)
                  if (!preview && status === 'completed' && !workoutTracked.current) {
                    workoutTracked.current = true
                    trackProductEvent({ ...eventContext(locale, plan.progress.productRegion), event_name: 'meaningful_action_completed', surface: 'today', action_kind: 'workout', outcome: 'completed' })
                  }
                }}
                preview={preview}
                workout={plan.workout}
              />
              <Link className="text-button" href={`${localizedPath(locale, '/app/plan')}${preview ? '?preview=1' : ''}`}>{fa ? 'مشاهده در برنامه' : 'View in Plan'}</Link>
            </section>
          ) : (
            <section className="today-rest" id="today-rest">
              <h2>{fa ? 'پیاده‌روی آرام پیشنهاد شده' : 'A gentle walk is suggested'}</h2>
              <p>{fa ? 'انجام‌ندادنش شکست نیست.' : 'Skipping it is not a failure.'}</p>
            </section>
          )}
          <section className="today-body">
            <h2>{fa ? 'حال بدن' : 'How you are'}</h2>
            <dl>
              <div id="today-recovery">
                <dt>{t('app.recovery')}</dt>
                <dd>{plan.progress.recoveryScore == null ? (
                  <button className="text-button" disabled={mutationsLocked} onClick={() => setCheckInOpen(true)} type="button">
                    <span className="sr-only">{t('app.recovery')} </span><RecoveryValue locale={locale} score={null} />
                  </button>
                ) : <RecoveryValue locale={locale} score={plan.progress.recoveryScore} />}</dd>
              </div>
              <div><dt>{t('app.readiness')}</dt><dd><bdi dir="ltr">{formatPercent(plan.progress.readiness, locale)}</bdi></dd></div>
            </dl>
          </section>
          <EatingOutCard locale={locale} plan={plan} />
        </aside>
      </div>

      {mealDetail ? <LazyOverlay><MealDetailSheet choice={mealDetail.choice} locale={locale} mealLabel={mealDetail.label} onClose={() => setMealDetail(null)} /></LazyOverlay> : null}
      {checkInOpen ? (
        <LazyOverlay>
        <CheckInSheet
          locale={locale}
          onClose={() => setCheckInOpen(false)}
          onSave={async (input) => {
            if (!preview) {
              const signature = JSON.stringify(input)
              if (dailyCheckInAttempt.current?.signature !== signature) {
                dailyCheckInAttempt.current = { signature, idempotencyKey: crypto.randomUUID() }
              }
              const result = await saveDailyCheckIn(
                input,
                plan.localDate ?? today,
                plan.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'),
                dailyCheckInAttempt.current.idempotencyKey,
              )
              dailyCheckInAttempt.current = null
              await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
              setCheckInJustSaved(true)
              trackProductEvent({ ...eventContext(locale, plan.progress.productRegion), event_name: 'daily_checkin_completed', surface: 'today', action_kind: 'daily_checkin', outcome: 'completed' })
              setSafety(result.safety)
              return result
            }
            const nextSafety: CheckInSafety = {
              level: input.redFlags?.length ? 'urgent' : input.painScore >= 4 || input.recoveryScore <= 2 ? 'caution' : 'normal',
              reasons: [],
            }
            setCheckInJustSaved(true)
            setSafety(nextSafety)
            return { safety: nextSafety }
          }}
        />
        </LazyOverlay>
      ) : null}
    </Page>
  )
}

function nextActionCopy({
  view,
  locale,
  restDay,
  nextMeal,
  nextChoice,
  workoutName,
  workoutSummary,
  allMealsCompleted,
}: {
  view: TodaySurface
  locale: AppLocale
  restDay: boolean
  nextMeal: MealSlot | null
  nextChoice: MealChoice | null
  workoutName: string
  workoutSummary: string
  allMealsCompleted: boolean
}) {
  const fa = locale === 'fa'
  if (view === 'safety') {
    return {
      title: fa ? 'تمرین امروز متوقف شده' : 'Today’s workout is paused',
      body: fa ? 'اول ایمنی. هیچ فشاری برای حفظ تداوم نیست.' : 'Safety comes first. There is no pressure to keep a streak.',
      action: fa ? 'دیدن راهنمای ایمنی' : 'View safety guidance',
      targetId: 'today-recovery',
    }
  }
  if (view === 'completed') {
    return {
      title: fa ? 'برنامه امروز کامل شد' : 'Today’s plan is complete',
      body: fa ? 'تمرین و وعده‌های برنامه‌ریزی‌شده ثبت شدند. می‌توانی آخرین ثبت را برگردانی.' : 'Your workout and planned meals are logged. You can undo the latest log.',
      action: fa ? 'بازکردن ثبت‌های امروز' : 'Open today’s logs',
      targetId: 'today-meal',
    }
  }
  if (view === 'rest' || restDay) {
    return {
      title: fa ? 'امروز برای سازگاری و استراحت است' : 'Today is for recovery and adaptation',
      body: fa ? 'یک پیاده‌روی آرام و ۸ دقیقه حرکت نرم پیشنهاد شده؛ انجام‌ندادن آن شکست محسوب نمی‌شود.' : 'A gentle walk and 8 minutes of mobility are suggested; skipping them is not treated as failure.',
      action: fa ? 'دیدن بازیابی پیشنهادی' : 'View recovery suggestion',
      targetId: 'today-rest',
    }
  }
  if (view === 'partial' && nextMeal && nextChoice) {
    return {
      title: fa ? `قدم بعدی ${localize(nextMeal.label, locale)} است` : `${localize(nextMeal.label, locale)} is next`,
      body: localize(nextChoice.name, locale),
      action: fa ? 'دیدن وعده بعدی' : 'View next meal',
      targetId: 'today-meal',
    }
  }
  if (!allMealsCompleted && nextMeal && nextChoice && view !== 'active') {
    return {
      title: localize(nextChoice.name, locale),
      body: localize(nextMeal.label, locale),
      action: fa ? 'دیدن وعده بعدی' : 'View next meal',
      targetId: 'today-meal',
    }
  }
  return {
    title: workoutName || (fa ? 'امروز یک تمرین داری' : 'A session is next'),
    body: workoutSummary || (fa ? 'وقتی آماده‌ای، جزییات تمرین را ببین.' : 'Review your session when you’re ready.'),
    action: fa ? 'شروع تمرین' : 'Start workout',
    targetId: 'today-workout',
  }
}

function TodayLoadingSkeleton({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <Page name="today" busyLabel={fa ? 'در حال بارگذاری امروز' : 'Loading today'} className="today-skeleton">
      <div className="today-skeleton__heading">
        <div className="today-skeleton__block today-skeleton__line today-skeleton__line--short" />
        <div className="today-skeleton__block today-skeleton__line today-skeleton__line--title" />
        <div className="today-skeleton__block today-skeleton__line" />
      </div>
      <div className="today-skeleton__board">
        <div className="today-skeleton__block today-skeleton__lead" />
        <div className="today-skeleton__block today-skeleton__facts" />
      </div>
      <div className="today-skeleton__block today-skeleton__targets" />
      <div className="today-skeleton__main">
        <div className="today-skeleton__block today-skeleton__meal" />
        <div className="today-skeleton__block today-skeleton__side" />
      </div>
      <p className="today-skeleton__note">{fa ? 'در حال چیدن امروز…' : 'Setting up today…'}</p>
    </Page>
  )
}
