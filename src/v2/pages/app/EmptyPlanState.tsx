import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { localizedPath } from '../../router/route-utils'
import { EmptyState } from '../../ui/feedback'
import { Strokes } from '../../ui/Strokes'
import { strokesFor } from '../../ui/stroke-items'
import '../../../styles/today.css'

export function EmptyPlanState({ locale }: { locale: AppLocale }) {
  const fa = locale === 'fa'
  return (
    <EmptyState
      action={(
        <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/app/build-plan')}>
          {fa ? 'ساخت برنامه' : 'Build a plan'}
        </Link>
      )}
      className="empty-plan-state"
      data-inventory="PLAN-07"
      icon={<Strokes items={strokesFor(0, 30)} size="md" />}
      title={fa ? 'هنوز برنامه‌ای فعال نیست' : 'No active plan'}
    >
      {fa ? 'پرامپت آماده را به هوش مصنوعی خودت بده و فایلش را برگردان تا برنامه‌ی سی‌روزه‌ات ساخته شود. رایگان است.' : 'Give the ready prompt to your own AI and bring its file back to get your thirty-day plan. It is free.'}
    </EmptyState>
  )
}
