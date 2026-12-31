import { AlertOctagon, Check, TriangleAlert, WifiOff } from 'lucide-react'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { saveDailyCheckIn } from '../../checkins/repository'
import { eventContext, trackProductEvent } from '../../analytics/events'
import type { CheckInSafety } from '../../checkins/contracts'
import { CheckInSheet, MealDetailSheet, LazyOverlay } from '../../components/LazyOverlay'
import { useWorkoutSession } from '../../components/use-workout-session'
import { loggedSetCount } from '../../components/workout-state'
import { completeMeal, currentLocalDate, logMealSelection, skipMeal, undoMeal } from '../../data/repository'
import type { WorkoutSession } from '../../data/workout'
import { localize, type MealChoice, type MealSlot, type MomentumPlanView } from '../../data/types'
import { formatClock, formatEnergy, formatGrams, formatNumber } from '../../lib/format'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { localizedPath } from '../../router/route-utils'
import { Button } from '../../ui/primitives'
import { EmptyPlanState } from './EmptyPlanState'
import { RecoveryValue } from './RecoveryValue'
import { EatingOutCard, WaterCard } from './DailyExtras'
import { MemberFeatureLock } from './MemberFeatureLock'
import { deriveMembershipStatus } from './me-state'
import { hasMemberFeatures } from '../../entitlement'
import { GenerationWait } from './GenerationWait'
import { useGenerationWait } from './use-generation-wait'
import {
  deriveTodaySurface,
  formatLastSync,
  mealIsSettled,
  mealStatus,
  periodPosition,
  type MealStatus,
  readStoredLastSync,
  writeStoredLastSync,
  type TodaySurface,
} from './today-state'
import { Page } from '../../ui/layout'
import { formatWeekdayDate } from '../../ui/localized-date'
import { Notice } from '../../ui/feedback'
import { MonthLine, Strokes } from '../../ui/Strokes'
import { strokesFor } from '../../ui/stroke-items'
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
  const [swapLocked, setSwapLocked] = useState(false)
  const canSwapMeals = hasMemberFeatures(deriveMembershipStatus(plan), preview)
  const [checkInOpen, setCheckInOpen] = useState(false)
  const [checkInJustSaved, setCheckInJustSaved] = useState(false)
  const checkInSaved = checkInJustSaved || Boolean(plan?.checkInToday)
  const [safety, setSafety] = useState<CheckInSafety | null>(null)
  const [mealDetail, setMealDetail] = useState<{ choice: MealChoice; label: string } | null>(null)
  const mutationAttempts = useRef<Record<string, { signature: string; idempotencyKey: string }>>({})
  const dailyCheckInAttempt = useRef<{ signature: string; idempotencyKey: string } | null>(null)
  const planViewTracked = useRef(false)
  const today = currentLocalDate(plan?.timezone)
  const { session } = useWorkoutSession({ workout: plan?.workout ?? null, localDate: plan?.localDate ?? today, preview })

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
    workoutStatus: session?.status ?? 'idle',
    loadError: loadError || surface === 'load-error',
    preparing: preparing || surface === 'preparing',
  })
  const view = surface ?? derived
  const syncedAt = lastSyncedAt ?? readStoredLastSync()
  const mutationsLocked = view === 'offline' || view === 'stale' || view === 'load-error' || (!preview && !online)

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
  const nextMeal = incompleteMeals.find((meal) => meal.time !== '—' && meal.time >= currentTime)
    ?? incompleteMeals[0]
    ?? null
  // The server counts what it has saved; a meal logged a moment ago is added here until it catches up.
  const eatenCalories = orderedMeals.reduce((sum, meal) => {
    const saved = meal.completionStatus === 'completed'
    const now = mealStatus(meal, mealOverrides) === 'completed'
    return saved === now ? sum : sum + (now ? 1 : -1) * (selectedOption(meal, selectedMeals)?.nutrition.calories ?? 0)
  }, plan.progress.loggedCalories)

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
          <span>{fa ? 'برنامه تازه نشد. چیزی پاک نشده و ثبت بعد از تازه شدن باز می‌شود.' : 'Refresh failed. Your plan and entered values are kept; saving is disabled until the plan refreshes.'}</span>
          <Button onClick={onRetry} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button>
        </Notice>
      ) : null}
      {view === 'offline' ? (
        <Notice className="today-banner">
          <WifiOff size={16} />
          <span>{fa ? `اینترنت قطع است. این نسخه مال ${formatLastSync(syncedAt, locale)} است و ثبت با برگشت اتصال باز می‌شود.` : `You’re offline. Last synced ${formatLastSync(syncedAt, locale)}. Logging opens again when you reconnect.`}</span>
        </Notice>
      ) : null}
      {view === 'stale' ? (
        <Notice tone="warning" className="today-banner">
          <TriangleAlert size={16} />
          <span>{fa ? 'این نسخه شاید مال امروز نباشد. ثبت بعد از تازه شدن برنامه باز می‌شود.' : 'This copy may be out of date. Logging opens after the plan refreshes.'}</span>
        </Notice>
      ) : null}
      {view === 'safety' ? (
        <Notice tone="error" className="today-banner">
          <AlertOctagon size={16} />
          <span>{fa ? 'امروز تمرین نکن. اگر علامتت شدید یا ناگهانی است، همین حالا کمک فوری بگیر.' : 'Do not train today. If your symptoms are severe or sudden, get urgent help now.'}</span>
        </Notice>
      ) : null}
      <Stage className="today-stage" exercises={plan.workout ? plan.workout.exerciseDetails : [REST_WALK]} locale={locale}>
        <WorkoutStage locale={locale} plan={plan} preview={preview} safety={view === 'safety'} session={session} />
      </Stage>

      <div className="today-columns">
        <section aria-labelledby="today-meals-title" className="today-timeline">
          <header className="today-section-head">
            <h2 id="today-meals-title">{fa ? 'وعده‌ها' : 'Meals'}</h2>
            <p>{fa ? `${formatNumber(eatenCalories, locale)} از ${formatEnergy(plan.targets.calories, locale)}` : `${formatNumber(eatenCalories, locale)} of ${formatEnergy(plan.targets.calories, locale)}`}</p>
          </header>
          {mealError ? <Notice tone="error">{mealError}</Notice> : null}
          <ul className="today-timeline-list">
            {orderedMeals.map((meal) => {
              const status = mealStatus(meal, mealOverrides)
              const choice = selectedOption(meal, selectedMeals)
              const label = localize(meal.label, locale)
              if (meal.id === nextMeal?.id && choice) {
                return (
                  <li className="next-meal" key={meal.id}>
                    <p className="next-meal__when">
                      <span>{label}</span>
                      <bdi dir="ltr">{formatClock(meal.time, locale)}</bdi>
                    </p>
                    <h3>{localize(choice.name, locale)}</h3>
                    <p className="next-meal__facts">
                      <span>{formatEnergy(choice.nutrition.calories, locale)}</span>
                      <span>{formatGrams(choice.nutrition.protein, locale)} {fa ? 'پروتیین' : 'protein'}</span>
                      {choice.cookingMinutes ? <span>{fa ? `${formatNumber(choice.cookingMinutes, locale)} دقیقه پخت` : `${choice.cookingMinutes} min to cook`}</span> : null}
                    </p>
                    <div className="next-meal__actions">
                      <Button disabled={mutationsLocked} loading={savingSlot === meal.id} onClick={() => void markComplete(meal.id, choice.id)}>
                        <Check size={18} />{fa ? 'خوردم' : 'I ate this'}
                      </Button>
                      <Button onClick={() => setMealDetail({ choice, label })} variant="secondary">{fa ? 'طرز تهیه' : 'Recipe'}</Button>
                      <button className="text-button" disabled={mutationsLocked || Boolean(savingSlot)} onClick={() => void markSkipped(meal.id, choice.id)} type="button">{fa ? 'این وعده را نمی‌خورم' : 'Skip meal'}</button>
                    </div>
                    {meal.options.length > 1 ? (
                      <details className="next-meal__swap">
                        <summary>{fa ? 'چیز دیگری می‌خورم' : 'I’d rather have something else'}</summary>
                        <div className="meal-option-strip">
                          {meal.options.map((option) => (
                            <button
                              aria-pressed={option.id === choice.id}
                              className={option.id === choice.id ? 'is-selected' : ''}
                              disabled={mutationsLocked || Boolean(savingSlot)}
                              key={option.id}
                              onClick={() => void selectMeal(meal.id, option.id)}
                              type="button"
                            >
                              <strong>{localize(option.name, locale)}</strong>
                              <small>{formatEnergy(option.nutrition.calories, locale)}</small>
                            </button>
                          ))}
                        </div>
                        {swapLocked ? <MemberFeatureLock compact feature="meal-swaps" locale={locale} /> : null}
                      </details>
                    ) : null}
                  </li>
                )
              }
              return (
                <li className={`today-meal-row${status === 'completed' ? ' is-complete' : status === 'skipped' ? ' is-skipped' : ''}`} key={meal.id}>
                  <span className="today-meal-row__time"><bdi dir="ltr">{formatClock(meal.time, locale)}</bdi></span>
                  <div>
                    <h3>{choice ? localize(choice.name, locale) : label}</h3>
                    <p>{label}{fa ? '، ' : ', '}{status === 'completed' ? (fa ? 'خورده شد' : 'eaten') : status === 'skipped' ? (fa ? 'رد شد' : 'skipped') : choice ? formatEnergy(choice.nutrition.calories, locale) : ''}</p>
                  </div>
                  {status === 'planned' ? (
                    <div className="today-meal-row__actions">
                      <button aria-label={fa ? `رد کردن ${label}` : `Skip ${label}`} className="text-button" disabled={mutationsLocked || Boolean(savingSlot) || !choice} onClick={() => choice && void markSkipped(meal.id, choice.id)} type="button">{fa ? 'رد' : 'Skip'}</button>
                      <Button aria-label={fa ? `ثبت ${label}` : `Log ${label}`} disabled={mutationsLocked || Boolean(savingSlot) || !choice} icon={<Check />} loading={savingSlot === meal.id} onClick={() => choice && void markComplete(meal.id, choice.id)} variant="secondary" />
                    </div>
                  ) : (
                    <button aria-label={fa ? `برگرداندن ثبت ${label}` : `Undo ${label}`} className="text-button" disabled={mutationsLocked || savingSlot === meal.id} onClick={() => void revertMeal(meal.id)} type="button">{fa ? 'برگردان' : 'Undo'}</button>
                  )}
                </li>
              )
            })}
          </ul>
        </section>

        <div className="today-side">
          <WaterCard locale={locale} locked={mutationsLocked} onSaved={rememberWater} plan={plan} preview={preview} />
          <section className="today-body">
            <h2>{fa ? 'امروز حالت چطور است؟' : 'How are you today?'}</h2>
            {plan.checkInToday ? (
              <dl>
                <div><dt>{t('app.recovery')}</dt><dd><RecoveryValue locale={locale} score={plan.progress.recoveryScore} /></dd></div>
                {plan.progress.energyScore ? <div><dt>{fa ? 'انرژی' : 'Energy'}</dt><dd><RecoveryValue locale={locale} score={plan.progress.energyScore} /></dd></div> : null}
                {plan.progress.sleepMinutes ? <div><dt>{fa ? 'خواب' : 'Sleep'}</dt><dd>{formatNumber(plan.progress.sleepMinutes / 60, locale, { maximumFractionDigits: 1 })} {fa ? 'ساعت' : 'h'}</dd></div> : null}
              </dl>
            ) : !checkInSaved ? <p>{fa ? 'خواب، انرژی و درد را در نیم دقیقه بنویس' : 'Sleep, energy and pain, in half a minute'}</p> : null}
            <Button className="today-checkin-quiet" disabled={mutationsLocked} onClick={(event) => { event.currentTarget.focus({ preventScroll: true }); setCheckInOpen(true) }} variant="secondary">
              {checkInSaved ? <Check size={18} /> : null}{checkInSaved ? (fa ? 'چک‌این ثبت شد' : 'Check-in saved') : (fa ? 'چک‌این روزانه' : 'Daily check-in')}
            </Button>
          </section>
          <EatingOutCard locale={locale} plan={plan} />
        </div>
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

/** Today's training on the stage, with the one thing to do about it. */
function WorkoutStage({ locale, plan, preview, safety, session }: {
  locale: AppLocale
  plan: MomentumPlanView
  preview: boolean
  safety: boolean
  session: WorkoutSession | null
}) {
  const fa = locale === 'fa'
  const workout = plan.workout
  const words = (title: string, body: string, extra?: ReactNode) => <div className="today-now"><h2>{title}</h2><p>{body}</p>{extra}</div>
  if (safety) {
    return (
      <>
        {words(fa ? 'امروز استراحت کن' : 'Rest today', fa ? 'به خاطر چک‌این امروز، تمرین نگه داشته شد' : 'Training is on hold because of today’s check-in')}
        <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/safety')}>{fa ? 'راهنمای ایمنی' : 'View safety guidance'}</Link>
      </>
    )
  }
  if (!workout) return words(fa ? 'روز استراحت' : 'Rest day', fa ? 'اگر حالش را داشتی، کمی آرام راه برو' : 'Go for a gentle walk if you feel like it')
  const href = `${localizedPath(locale, '/app/workout')}${preview ? '?preview=1' : ''}`
  const name = localize(workout.name, locale)
  if (session) {
    const total = session.exercises.reduce((sum, exercise) => sum + exercise.sets.length, 0)
    const logged = loggedSetCount(session)
    const over = session.status === 'completed' || session.status === 'stopped'
    const sets = fa ? `${formatNumber(logged, locale)} از ${formatNumber(total, locale)} ست` : `${logged} of ${total} sets`
    return (
      <>
        {words(
          session.status === 'completed' ? (fa ? `${name} تمام شد` : `${name} is done`) : name,
          session.status === 'stopped' ? (fa ? `${sets}، زودتر تمام شد` : `${sets}, ended early`) : sets,
          <Strokes className="today-now__sets" items={strokesFor(logged, Math.min(total, 30)).map((item, index) => (!over && index === logged ? { state: 'now' as const } : item))} />,
        )}
        <Link className={`orbit-button orbit-button--${over ? 'secondary' : 'primary'}`} href={href}>{over ? (fa ? 'دیدن نتیجه' : 'See the session') : (fa ? 'ادامه‌ی تمرین' : 'Continue workout')}</Link>
      </>
    )
  }
  return (
    <>
      {words(name, fa
        ? `${formatNumber(workout.durationMinutes, locale)} دقیقه، ${formatNumber(workout.exercises, locale)} حرکت، ${intensityLabel(workout.intensity, locale)}`
        : `${workout.durationMinutes} min, ${workout.exercises} exercises, ${intensityLabel(workout.intensity, locale).toLowerCase()}`)}
      <Link className="orbit-button orbit-button--primary" href={href}>{fa ? 'برو سر تمرین' : 'Go to workout'}</Link>
    </>
  )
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
