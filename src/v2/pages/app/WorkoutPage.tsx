import { ChevronLeft } from 'lucide-react'
import { useEffect, useRef } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { WorkoutLogger } from '../../components/WorkoutLogger'
import { useWorkoutSession } from '../../components/use-workout-session'
import { currentLocalDate } from '../../data/repository'
import { localize, type MomentumPlanView } from '../../data/types'
import { formatNumber } from '../../lib/format'
import { localizedPath } from '../../router/route-utils'
import { Page } from '../../ui/layout'
import { Notice } from '../../ui/feedback'
import { EmptyPlanState } from './EmptyPlanState'
import { deriveTodaySurface, workoutIsLocked } from './today-state'

/** Today's session on a screen of its own, with nothing else in the way. */
export function WorkoutPage({ locale, plan, preview, loading = false, loadError = false }: {
  locale: AppLocale
  plan: MomentumPlanView | null
  preview: boolean
  loading?: boolean
  loadError?: boolean
}) {
  const fa = locale === 'fa'
  const online = useOnlineStatus()
  const today = currentLocalDate(plan?.timezone)
  const localDate = plan?.localDate ?? today
  const { session } = useWorkoutSession({ workout: plan?.workout ?? null, localDate, preview })
  const tracked = useRef(false)
  const finished = session?.status === 'completed'
  const wasOpen = useRef(false)
  useEffect(() => {
    if (session?.status === 'in_progress') wasOpen.current = true
    if (preview || !finished || !wasOpen.current || tracked.current) return
    tracked.current = true
    trackProductEvent({ ...eventContext(locale, plan?.progress.productRegion), event_name: 'meaningful_action_completed', surface: 'today', action_kind: 'workout', outcome: 'completed' })
  }, [finished, locale, plan?.progress.productRegion, preview, session?.status])

  const back = `${localizedPath(locale, '/app/today')}${preview ? '?preview=1' : ''}`
  if (loading && !plan) return <Page busyLabel={fa ? 'در حال آوردن تمرین' : 'Loading the workout'} name="workout"><div className="skeleton-card" /></Page>
  if (!plan) return <EmptyPlanState locale={locale} />

  const view = deriveTodaySurface({ plan, online, today, safetyLevel: plan.checkInToday?.safetyLevel ?? null, loadError })
  const locked = workoutIsLocked(view)
  const workout = plan.workout
  return (
    <Page name="workout">
      <header className="workout-page__head">
        <Link className="text-button workout-page__back" href={back}><ChevronLeft aria-hidden="true" className="directional-icon" size={18} />{fa ? 'امروز' : 'Today'}</Link>
        <h1>{workout ? localize(workout.name, locale) : (fa ? 'امروز تمرین نداری' : 'No workout today')}</h1>
        {workout && !session ? <p>{fa ? `${formatNumber(workout.exerciseDetails.length, locale)} حرکت، حدود ${formatNumber(workout.durationMinutes, locale)} دقیقه` : `${workout.exerciseDetails.length} exercises, about ${workout.durationMinutes} minutes`}</p> : null}
        {!workout ? <p>{fa ? 'روز استراحت هم بخشی از برنامه است' : 'A rest day is part of the plan too'}</p> : null}
      </header>
      {locked && workout ? (
        <Notice className="workout-page__locked" tone="warning">
          {view === 'safety'
            ? (fa ? 'به خاطر چک‌این امروز، تمرین نگه داشته شده است' : 'Training is on hold because of today’s check-in')
            : view === 'offline'
              ? (fa ? 'اینترنت قطع است. ثبت ست‌ها با برگشت اتصال باز می‌شود' : 'You’re offline. Logging opens again when you reconnect')
              : (fa ? 'برنامه هنوز تازه نشده است. ثبت ست‌ها بعد از آن باز می‌شود' : 'The plan has not refreshed yet. Logging opens after it does')}
        </Notice>
      ) : null}
      {workout ? <WorkoutLogger enabled={!locked} locale={locale} localDate={localDate} preview={preview} workout={workout} /> : null}
    </Page>
  )
}
