import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { currentWeekStart, saveWeeklyCheckIn } from '../../checkins/repository'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { LazyOverlay, WeeklyCheckInSheet } from '../../components/LazyOverlay'
import { localize, type MomentumPlanView } from '../../data/types'
import { formatNumber } from '../../lib/format'
import { localizedPath } from '../../router/route-utils'
import { Button, ContentCard, StatusPill } from '../../ui/primitives'
import { Textarea } from '../../ui/FormControls'
import { currentLocalDate, loadNextCycleNote, saveNextCycleNote } from '../../data/repository'
import { kilogramsToPounds, roundMeasurement } from '../../settings/measurement-system'
import {
  deriveMembershipStatus,
  NEXT_CYCLE_NOTE_MAX,
  NEXT_CYCLE_NOTE_SOFT,
} from './me-state'
import { WeekStrokes, WeightChart } from './ProgressCharts'
import { MemberFeatureLock } from './MemberFeatureLock'
import { hasMemberFeatures, PAYMENTS_LIVE } from '../../entitlement'
import {
  currentWeekIndex,
  deriveProgressSurface,
  formatLastSync,
  resolveWeeklySeries,
  type ProgressSurface,
} from './progress-state'
import { Page, PageHeader, SectionHeader } from '../../ui/layout'
import { Notice } from '../../ui/feedback'
import '../../../styles/me.css'

export function ProgressPage({
  locale,
  plan,
  preview,
  surface,
  lastSyncedAt,
  loadError = false,
  loading = false,
  onRetry,
}: {
  locale: AppLocale
  plan: MomentumPlanView | null
  preview: boolean
  surface?: ProgressSurface
  lastSyncedAt?: string
  loadError?: boolean
  loading?: boolean
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const fa = locale === 'fa'
  const [weeklyOpen, setWeeklyOpen] = useState(false)
  const [weeklySaved, setWeeklySaved] = useState(false)
  const [weeklyOutcome, setWeeklyOutcome] = useState<'normal' | 'caution' | 'referral' | null>(null)
  const [cycleNote, setCycleNote] = useState('')
  const [noteSaved, setNoteSaved] = useState(false)
  const [noteSaving, setNoteSaving] = useState(false)
  const [noteError, setNoteError] = useState(false)
  const today = currentLocalDate(plan?.timezone)
  const derived = deriveProgressSurface({
    plan,
    online: preview ? (surface === 'offline' ? false : online) : online,
    today,
    loading: loading || surface === 'loading',
    loadError: loadError || surface === 'load-error',
  })
  const view = surface && surface !== 'overview' ? surface : derived
  const syncedAt = lastSyncedAt
  const series = resolveWeeklySeries(plan)
  const totalWeeks = 5
  const membership = deriveMembershipStatus(plan)
  const showTrends = hasMemberFeatures(membership, preview)
  const showNextCycle = PAYMENTS_LIVE && (membership === 'gift' || membership === 'cancelled' || membership === 'expired' || membership === 'none' || plan?.progress.cycleEnding)
  const planEnd = plan?.version?.validTo
  const monthEnding = !PAYMENTS_LIVE && Boolean(planEnd && plan?.localDate && Date.parse(planEnd) - Date.parse(plan.localDate) <= 7 * 86_400_000)
  const writesLocked = !online || view === 'offline' || view === 'stale' || view === 'load-error'

  useEffect(() => {
    if (!showNextCycle || preview || !online) return
    let active = true
    void loadNextCycleNote()
      .then((note) => { if (active) setCycleNote(note) })
      .catch(() => undefined)
    return () => { active = false }
  }, [online, preview, showNextCycle])

  async function persistNextCycleNote() {
    if (writesLocked || noteSaving) return
    setNoteError(false)
    if (preview) {
      setNoteSaved(true)
      return
    }
    setNoteSaving(true)
    try {
      await saveNextCycleNote(cycleNote)
      setNoteSaved(true)
    } catch {
      setNoteError(true)
    } finally {
      setNoteSaving(false)
    }
  }

  if (view === 'loading') return <ProgressLoadingSkeleton locale={locale} />

  if (view === 'load-error' && !plan) {
    return (
      <Page name="progress">
        <ContentCard className="progress-status-card">
          <h1>{fa ? 'پیشرفتت باز نشد' : 'Your progress did not load'}</h1>
          <p>{fa ? 'ثبت‌هایت سر جایش است. اینترنت را بررسی کن و دوباره امتحان کن.' : 'What you logged is safe. Check your connection and try again.'}</p>
          <Button onClick={() => (onRetry ? onRetry() : window.location.reload())}>{fa ? 'تلاش دوباره' : 'Try again'}</Button>
        </ContentCard>
      </Page>
    )
  }

  if (view === 'empty') {
    return (
      <Page name="progress">
        <PageHeader
          title={fa ? 'هنوز چیزی ثبت نکرده‌ای' : 'Nothing logged yet'}
          description={fa ? 'با اولین وعده یا تمرینی که ثبت کنی، این صفحه پر می‌شود' : 'This page fills in with the first meal or workout you log'}
        />
        <section className="progress-report">
          <div>
            <h2>{fa ? 'این هفته چطور بود؟' : 'How was this week?'}</h2>
            <p>{fa ? 'انرژی، خستگی و درد؛ یک دقیقه وقت می‌برد' : 'Energy, recovery and pain; it takes a minute'}</p>
          </div>
          <Button disabled={writesLocked} onClick={() => setWeeklyOpen(true)}>{fa ? 'گزارش هفته' : 'Weekly report'}</Button>
        </section>
        {weeklyOpen ? <LazyOverlay><WeeklySheet locale={locale} onClose={() => setWeeklyOpen(false)} onOutcome={setWeeklyOutcome} onSaved={() => setWeeklySaved(true)} plan={plan} preview={preview} /></LazyOverlay> : null}
      </Page>
    )
  }

  const weekNumber = series[currentWeekIndex(series)]?.week ?? 1
  const change = plan ? plan.progress.currentWeight - plan.progress.startWeight : 0
  const usesUsCustomary = plan?.displayUnitSystem === 'us_customary'
  const currentWeight = plan
    ? roundMeasurement(usesUsCustomary ? kilogramsToPounds(plan.progress.currentWeight) : plan.progress.currentWeight)
    : 0
  const weightChange = roundMeasurement(usesUsCustomary ? kilogramsToPounds(Math.abs(change)) : Math.abs(change))
  const weightUnit = usesUsCustomary ? (fa ? 'پوند' : 'lb') : (fa ? 'کیلوگرم' : 'kg')

  return (
    <Page name="progress">
      {view === 'offline' || view === 'stale' || (view === 'load-error' && plan) ? (
        <Notice className="progress-banner" tone="warning">
          {view === 'load-error'
            ? (fa ? 'تازه نشد؛ نسخه‌ی قبلی را می‌بینی' : 'Not refreshed; you are seeing the last copy')
            : view === 'offline'
              ? (fa ? `اینترنت قطع است؛ نسخه‌ی ${formatLastSync(syncedAt, locale)} را می‌بینی` : `You are offline; this copy is from ${formatLastSync(syncedAt, locale)}`)
              : (fa ? 'این نسخه‌ی قبلی است و شاید کامل نباشد' : 'This is an earlier copy and may be incomplete')}
        </Notice>
      ) : null}
      <PageHeader
        title={t('app.progressTitle')}
        description={fa ? `هفته ${formatNumber(weekNumber, locale)} از ${formatNumber(totalWeeks, locale)}` : `Week ${weekNumber} of ${totalWeeks}`}
      />
      {plan ? (
        <section className="progress-weight">
          <div className="progress-weight__figure">
            <h2>{fa ? 'وزن فعلی' : 'Current weight'}</h2>
            <p><strong>{formatNumber(currentWeight, locale)}</strong> {weightUnit}</p>
            <p>{change === 0 ? (fa ? 'بدون تغییر' : 'No change') : `${formatNumber(weightChange, locale)} ${weightUnit} ${change < 0 ? (fa ? 'کاهش' : 'down') : (fa ? 'افزایش' : 'up')}`}</p>
          </div>
          {showTrends ? <WeightChart locale={locale} plan={plan} /> : null}
        </section>
      ) : null}
      {showTrends ? (
        <section className="progress-weeks">
          <SectionHeader title={fa ? 'هفته به هفته' : 'Week by week'} />
          <WeekStrokes locale={locale} series={series} />
        </section>
      ) : plan ? <MemberFeatureLock feature="progress-trends" locale={locale} /> : null}
      <section className="progress-report">
        <div>
          <h2>{weeklySaved ? (fa ? 'گزارش این هفته ذخیره شد' : 'This week’s report is saved') : (fa ? 'این هفته چطور بود؟' : 'How was this week?')}</h2>
          <p>{weeklySaved ? (fa ? 'برنامه‌ی این ماه همان است که بود' : 'This month’s plan stays as it was') : (fa ? 'انرژی، خستگی و درد؛ یک دقیقه وقت می‌برد' : 'Energy, recovery and pain; it takes a minute')}</p>
        </div>
        <Button disabled={writesLocked} onClick={() => setWeeklyOpen(true)}>{weeklySaved ? (fa ? 'دیدن نتیجه' : 'See the result') : (fa ? 'گزارش هفته' : 'Weekly report')}</Button>
      </section>
      {weeklyOutcome ? <WeeklyOutcomeCard locale={locale} outcome={weeklyOutcome} /> : null}
      {monthEnding ? (
        <ContentCard className="progress-next-cycle">
          <h2>{fa ? 'این ماه رو به پایان است' : 'This month is almost over'}</h2>
          <p>{fa ? 'متن ماه بعد، نتیجه‌ی همین ماه را هم دارد: آن‌چه انجام دادی، انرژی و تغییر وزنت.' : 'Next month’s text includes how this one went: what you did, your energy and your weight.'}</p>
          <div className="progress-next-cycle__actions">
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/app/build-plan')}>{fa ? 'ساخت برنامه‌ی ماه بعد' : 'Build next month’s plan'}</Link>
          </div>
        </ContentCard>
      ) : null}
      {showNextCycle ? (
        <ContentCard className="progress-next-cycle">
          <StatusPill tone="brand">{membership === 'gift' ? (fa ? 'هدیه ماه اول استفاده شد' : 'First-month gift used') : (fa ? 'ماه بعد' : 'Next month')}</StatusPill>
          <h2>{fa ? 'ماه رایگان تمام می‌شود؛ برنامه بعد با عضویت ساخته می‌شود' : 'The free month is ending; the next plan needs membership'}</h2>
          <p>{fa ? 'از آخرین گزارش هفتگی می‌فهمی ماه بعد چیست. هدیه، برنامه کامل ۳۰روزه ماه اول بود.' : 'The last weekly report is where you see what happens next. The gift covered the complete 30-day first-month plan.'}</p>
          <Textarea
            label={fa ? 'یادداشت برای ماه بعد (اختیاری)' : 'Note for next month (optional)'}
            maxLength={NEXT_CYCLE_NOTE_MAX}
            onChange={(event) => { setCycleNote(event.target.value); setNoteSaved(false) }}
            rows={3}
            value={cycleNote}
          />
          <span className="me-char-count">{cycleNote.length >= NEXT_CYCLE_NOTE_SOFT ? `${cycleNote.length}/${NEXT_CYCLE_NOTE_MAX}` : null}</span>
          {noteError ? <Notice tone="error">{fa ? 'یادداشت ذخیره نشد. متن روی صفحه مانده است.' : 'The note was not saved. Your text remains on this page.'}</Notice> : null}
          <div className="progress-next-cycle__actions">
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/pricing')}>{fa ? 'شروع عضویت' : 'Start membership'}</Link>
            <Button disabled={writesLocked} loading={noteSaving} onClick={() => void persistNextCycleNote()} variant="secondary">{noteSaved ? (fa ? 'یادداشت ذخیره شد' : 'Note saved') : (fa ? 'ذخیره یادداشت' : 'Save note')}</Button>
          </div>
        </ContentCard>
      ) : null}
      {plan?.progress.recentCheckIns.length ? (
        <section className="progress-checkins">
          <SectionHeader title={fa ? 'یادداشت روزها' : 'Notes on the days'} />
          <ul>{plan.progress.recentCheckIns.map((checkIn) => <li key={`${checkIn.date.en}-${checkIn.score}`}><span><strong>{localize(checkIn.date, locale)}</strong><small>{localize(checkIn.note, locale)}</small></span>{checkIn.weight != null ? <span>{formatNumber(roundMeasurement(usesUsCustomary ? kilogramsToPounds(checkIn.weight) : checkIn.weight), locale)} {weightUnit}</span> : null}</li>)}</ul>
        </section>
      ) : null}
      {weeklyOpen ? <LazyOverlay><WeeklySheet locale={locale} onClose={() => setWeeklyOpen(false)} onOutcome={setWeeklyOutcome} onSaved={() => setWeeklySaved(true)} plan={plan} preview={preview} /></LazyOverlay> : null}
    </Page>
  )
}

function WeeklySheet({
  locale,
  onClose,
  onOutcome,
  onSaved,
  plan,
  preview,
}: {
  locale: AppLocale
  onClose: () => void
  onOutcome: (value: 'normal' | 'caution' | 'referral') => void
  onSaved: () => void
  plan: MomentumPlanView | null
  preview: boolean
}) {
  const timezone = plan?.timezone ?? (Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC')
  const weekStart = currentWeekStart(timezone)
  const pendingAttempt = useRef<{ signature: string; idempotencyKey: string } | null>(null)
  return (
    <WeeklyCheckInSheet locale={locale} onClose={onClose} onSave={async (input) => {
      const referral = input.conditionChange === 'new_condition' || input.conditionChange === 'injury_or_worsening_pain'
      const caution = input.painTrend === 'worse' || input.recoveryTrend === 'worse'
      const level = input.redFlags?.length ? 'urgent' as const : referral ? 'caution' as const : caution ? 'caution' as const : 'normal' as const
      const result = preview || !plan
        ? {
            checkin: {
              id: crypto.randomUUID(),
              week_start: weekStart,
              updated_at: new Date().toISOString(),
              trend_summary: {
                current: { adherence_percent: 84, pain_score: 1.5, recovery_score: 3.8, training_difficulty_score: 3.2 },
                previous: { adherence_percent: 79, pain_score: 2.1, recovery_score: 3.4, training_difficulty_score: 3.6 },
                delta: { adherence_percent: 5, pain_score: -0.6, recovery_score: 0.4, training_difficulty_score: -0.4 },
                current_daily_count: 5,
                previous_daily_count: 6,
              },
            },
            safety: { level, reasons: referral ? ['professional_referral'] : [] },
          }
        : await (async () => {
            const signature = JSON.stringify(input)
            if (pendingAttempt.current?.signature !== signature) {
              pendingAttempt.current = { signature, idempotencyKey: crypto.randomUUID() }
            }
            const saved = await saveWeeklyCheckIn(input, weekStart, timezone, pendingAttempt.current.idempotencyKey)
            pendingAttempt.current = null
            trackProductEvent({ ...eventContext(locale, plan.progress.productRegion), event_name: 'weekly_checkin_completed', surface: 'progress', action_kind: 'weekly_checkin', outcome: 'completed' })
            return saved
          })()
      onSaved()
      onOutcome(result.safety.reasons.includes('professional_referral') ? 'referral' : result.safety.level === 'caution' || result.safety.level === 'urgent' ? 'caution' : 'normal')
      return result
    }} />
  )
}

function WeeklyOutcomeCard({ locale, outcome }: { locale: AppLocale; outcome: 'normal' | 'caution' | 'referral' }) {
  const fa = locale === 'fa'
  const copy = {
    normal: {
      title: fa ? 'همه چیز رو به راه است' : 'You are on track',
      body: fa ? 'با همین برنامه ادامه بده' : 'Carry on with the same plan',
    },
    caution: {
      title: fa ? 'این هفته کمی سبک‌تر پیش برو' : 'Take it a little easier this week',
      body: fa ? 'وزنه یا تعداد ست را کمتر کن و بیشتر بخواب' : 'Use less weight or fewer sets, and sleep more',
    },
    referral: {
      title: fa ? 'پیش از ادامه با پزشک صحبت کن' : 'Talk to a doctor before continuing',
      body: fa ? 'تمرین را نگه دار تا نظر پزشک یا فیزیوتراپ را بگیری' : 'Hold the training until a doctor or physiotherapist has had a look',
    },
  }[outcome]
  return (
    <Notice title={copy.title} tone={outcome === 'normal' ? 'success' : 'warning'}>{copy.body}</Notice>
  )
}

function ProgressLoadingSkeleton({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <Page name="progress" busyLabel={fa ? 'در حال بارگذاری پیشرفت' : 'Loading progress'} className="progress-skeleton">
      <div className="progress-skeleton__heading">
        <div className="progress-skeleton__block progress-skeleton__line progress-skeleton__line--short" />
        <div className="progress-skeleton__block progress-skeleton__line progress-skeleton__line--title" />
        <div className="progress-skeleton__block progress-skeleton__line" />
      </div>
      <div className="progress-skeleton__block progress-skeleton__chart" />
      <div className="progress-skeleton__metrics">
        {Array.from({ length: 4 }, (_, index) => <div className="progress-skeleton__block progress-skeleton__metric" key={index} />)}
      </div>
      <p className="progress-skeleton__note">{fa ? 'در حال باز کردن…' : 'Loading…'}</p>
    </Page>
  )
}
