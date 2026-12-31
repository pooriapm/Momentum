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
      title={fa ? 'هنوز برنامه‌ای نداری' : 'No plan yet'}
    >
      {fa ? 'وعده‌ها، تمرین‌ها و فهرست خرید سی روز این‌جا می‌آید' : 'Thirty days of meals, workouts and shopping will be here'}
    </EmptyState>
  )
}
