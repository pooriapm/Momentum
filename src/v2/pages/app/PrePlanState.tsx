import { ShieldAlert } from 'lucide-react'
import { lazy, Suspense } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import type { AccountDashboardView } from '../../data/repository'
import { localizedPath } from '../../router/route-utils'
import { PageSkeleton } from '../../ui/primitives'
import { MonthLine } from '../../ui/Strokes'
import './build-plan.css'

const BuildPlanPage = lazy(async () => ({ default: (await import('./BuildPlanPage')).BuildPlanPage }))

/** What a signed-in person without a plan sees: finish setup, a safety stop, or building the plan. */
export function PrePlanState({ account, locale }: { account: AccountDashboardView; locale: AppLocale }) {
  const fa = locale === 'fa'
  const withdrawn = account.automationBlockReason === 'health_consent_withdrawn'
  const blocked = account.onboardingStatus === 'automation_blocked' || account.aiPlanAccess.state === 'safety_blocked'

  if (blocked || account.onboardingStatus !== 'complete') {
    return (
      <div className="pre-plan-state screen-enter">
        {blocked ? <span className="pre-plan-state__icon"><ShieldAlert size={18} /></span> : <MonthLine day={1} label="" />}
        <h1>{withdrawn ? (fa ? 'اجازه را پس گرفته‌ای' : 'You withdrew permission') : blocked ? (fa ? 'این برنامه برای تو مناسب نیست' : 'This plan is not right for you') : (fa ? 'چند پرسش مانده است' : 'A few questions left')}</h1>
        <p>{withdrawn
          ? (fa ? 'بدون اجازه‌ی استفاده از پاسخ‌های سلامت، برنامه‌ی تازه‌ای ساخته نمی‌شود.' : 'Without permission to use your health answers, no new plan is built.')
          : blocked
            ? (fa ? 'با شرایط سلامتی که نوشته‌ای، غذا و تمرین را باید پزشک یا متخصص برایت بچیند، نه یک برنامه‌ی خودکار.' : 'With the health details you gave, food and training should be planned by a doctor or specialist, not automatically.')
            : (fa ? 'برنامه از روی پاسخ‌هایت ساخته می‌شود. هر چه نوشته‌ای ذخیره شده است.' : 'Your plan is made from your answers. What you wrote so far is saved.')}</p>
        {blocked ? null : <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/onboarding')}>{fa ? 'ادامه‌ی پرسش‌ها' : 'Continue'}</Link>}
        <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>{fa ? 'دیدن نمونه' : 'View preview'}</Link>
      </div>
    )
  }

  return <Suspense fallback={<PageSkeleton />}><BuildPlanPage locale={locale} /></Suspense>
}
