import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { LazyOverlay, MealDetailSheet } from '../../components/LazyOverlay'
import { currentLocalDate } from '../../data/repository'
import { localize, type MealChoice, type MealSlot, type MomentumPlanView } from '../../data/types'
import { hasMemberFeatures } from '../../entitlement'
import { Page, PageHeader } from '../../ui/layout'
import { Button } from '../../ui/primitives'
import { SegmentedControl } from '../../ui/SegmentedControl'
import { Notice } from '../../ui/feedback'
import { EmptyPlanState } from './EmptyPlanState'
import { MemberFeatureLock } from './MemberFeatureLock'
import { ShoppingLedger } from './ShoppingLedger'
import { deriveMembershipStatus } from './me-state'
import {
  daysBetween,
  derivePlanSurface,
  formatLastSync,
  groceryShareText,
  planDays,
  readShoppingChecks,
  readStoredLastSync,
  shoppingPlanKey,
  type PlanSegment,
  type PlanSurface,
  writeShoppingChecks,
  writeStoredLastSync,
} from './plan-state'
import { NextPeriod, PlanDay, PlanErrorState, PlanGroceryView, PlanLoadingSkeleton, PlanMonth } from './plan-views'
import '../../../styles/plan.css'

/** The next plan is worth a mention once this few days are left. */
const NEXT_PERIOD_DAYS = 5

export function PlanPage({
  locale,
  plan,
  preview = false,
  surface,
  lastSyncedAt,
  loadError = false,
  loading = false,
  initialSegment = 'days',
  onRetry,
}: {
  locale: AppLocale
  plan: MomentumPlanView | null
  preview?: boolean
  surface?: PlanSurface
  lastSyncedAt?: string
  loadError?: boolean
  loading?: boolean
  initialSegment?: PlanSegment
  onRetry?: () => void
}) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const fa = locale === 'fa'
  const [segment, setSegment] = useState<PlanSegment>(initialSegment)
  const [selectedDate, setSelectedDate] = useState('')
  const [mealDetail, setMealDetail] = useState<{ choice: MealChoice; meal: MealSlot } | null>(null)
  const [checkedShoppingItems, setCheckedShoppingItems] = useState<Record<string, Set<string>>>({})
  const memberFeatures = hasMemberFeatures(deriveMembershipStatus(plan), preview)
  const planViewTracked = useRef(false)
  const today = currentLocalDate(plan?.timezone)

  useEffect(() => {
    if (online && plan) writeStoredLastSync()
  }, [online, plan])

  useEffect(() => {
    if (preview || !online || !plan || planViewTracked.current) return
    planViewTracked.current = true
    trackProductEvent({ ...eventContext(locale, plan.progress.productRegion), event_name: 'plan_viewed', surface: 'plan', action_kind: 'plan', outcome: 'viewed' })
  }, [locale, online, plan, preview])

  const view = surface ?? derivePlanSurface({ plan, online, today, loading, loadError })
  const syncedAt = lastSyncedAt ?? readStoredLastSync()

  if (view === 'loading') return <PlanLoadingSkeleton locale={locale} />
  if (view === 'error' && !plan) return <PlanErrorState locale={locale} onRetry={onRetry} />
  if (view === 'empty' || !plan) return <EmptyPlanState locale={locale} />

  const activePlan = plan
  const days = planDays(activePlan)
  const day = days.find((item) => item.localDate === selectedDate)
    ?? days.find((item) => item.localDate === (activePlan.localDate ?? today))
    ?? days.find((item) => item.localDate >= today)
    ?? days[days.length - 1]!
  const daysLeft = daysBetween(today, days[days.length - 1]!.localDate)

  const shoppingKey = shoppingPlanKey(activePlan)
  const hasShoppingLedger = Boolean(activePlan.days?.some((item) => item.meals.some((meal) => meal.options.some((option) => option.ingredients?.length))))
  const groceryChecks = checkedShoppingItems[shoppingKey] ?? readShoppingChecks(shoppingKey)

  function toggleShopping(itemKey: string) {
    setCheckedShoppingItems((current) => {
      const next = new Set(current[shoppingKey] ?? readShoppingChecks(shoppingKey))
      if (next.has(itemKey)) next.delete(itemKey)
      else next.add(itemKey)
      writeShoppingChecks(shoppingKey, next)
      return { ...current, [shoppingKey]: next }
    })
  }

  async function shareGrocery() {
    const text = groceryShareText(activePlan.shoppingGroups, (value) => localize(value, locale))
    try {
      if (navigator.share) await navigator.share({ text })
      else if (navigator.clipboard) await navigator.clipboard.writeText(text)
    } catch {
      /* user cancelled share */
    }
  }

  const inventoryId = view === 'error' ? 'PLAN-10' : view === 'offline' || view === 'stale' ? 'PLAN-09' : segment === 'days' ? 'PLAN-01' : 'PLAN-04'
  return (
    <Page name="plan" data-inventory={inventoryId}>
      <PageHeader title={t('app.planTitle')} />

      {view === 'offline' || view === 'stale' || view === 'error' ? (
        <Notice action={view === 'error' && onRetry ? <Button onClick={onRetry} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button> : undefined} tone="warning">
          {fa ? `نسخه‌ی ذخیره‌شده را می‌بینی، از ${formatLastSync(syncedAt, locale)}` : `You are seeing the saved copy from ${formatLastSync(syncedAt, locale)}`}
        </Notice>
      ) : null}

      <SegmentedControl
        className="plan-view-switch"
        idPrefix="plan"
        items={[{ value: 'days', label: fa ? 'روزها' : 'Days' }, { value: 'grocery', label: fa ? 'خرید' : 'Shopping' }]}
        label={fa ? 'بخش برنامه' : 'Plan section'}
        onChange={setSegment}
        value={segment}
      />

      {segment === 'days' ? (
        <div className="motion-panel plan-stack" id="plan-panel-days">
          <PlanMonth days={days} locale={locale} onSelect={setSelectedDate} selected={day.localDate} today={today} />
          <PlanDay day={day} locale={locale} onOpenMeal={(meal, choice) => setMealDetail({ meal, choice })} preview={preview} today={today} />
          {daysLeft <= NEXT_PERIOD_DAYS ? <NextPeriod daysLeft={daysLeft} locale={locale} /> : null}
        </div>
      ) : (
        <div className="motion-panel" id="plan-panel-grocery">
          {memberFeatures && hasShoppingLedger ? (
            <ShoppingLedger locale={locale} plan={activePlan} preview={preview} today={activePlan.localDate ?? today} />
          ) : memberFeatures ? (
            <PlanGroceryView checkedItems={groceryChecks} locale={locale} onShare={() => void shareGrocery()} onToggle={toggleShopping} plan={activePlan} />
          ) : <MemberFeatureLock feature="shopping-list" locale={locale} />}
        </div>
      )}

      {mealDetail ? (
        <LazyOverlay>
          <MealDetailSheet
            alternatives={mealDetail.meal.options}
            choice={mealDetail.choice}
            locale={locale}
            mealLabel={localize(mealDetail.meal.label, locale)}
            onClose={() => setMealDetail(null)}
          />
        </LazyOverlay>
      ) : null}
    </Page>
  )
}
