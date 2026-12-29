import { useEffect, useState } from 'react'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { formatNumber } from '../../lib/format'
import { Strokes } from '../../ui/Strokes'
import type { GenerationWaitPhase } from './generation-wait'
import { PLAN_BUILD_STAGES, planBuildPace, readPlanBuildEstimate, resolvePlanBuildShow } from './plan-build-show'

const DAYS = 30

export function PlanBuildShow({
  locale,
  phase,
  startedAt,
  statusLabel,
}: {
  locale: AppLocale
  phase: GenerationWaitPhase
  startedAt: number
  statusLabel: string
}) {
  const [estimateMs] = useState(() => readPlanBuildEstimate())
  const [now, setNow] = useState(() => Date.now())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const frame = resolvePlanBuildShow({
    elapsedMs: Math.max(0, now - startedAt),
    estimateMs,
    phase,
  })
  const stage = PLAN_BUILD_STAGES[frame.stageIndex] ?? PLAN_BUILD_STAGES[0]
  const detail = stage.details[locale][frame.detailIndex] ?? stage.details[locale][0]
  const stepLabel = locale === 'fa' ? 'مرحله' : 'Step'
  const drawn = Math.min(DAYS - 1, Math.floor(frame.bar * DAYS))

  return (
    <div className="plan-build__show">
      <Strokes className="plan-build__month" items={Array.from({ length: DAYS }, (_, index) => ({ state: index < drawn ? 'done' : index === drawn ? 'now' : 'next' }))} size="lg" />
      <p className="orbit-eyebrow">{statusLabel}</p>
      <h1 key={stage.id}>{stage.title[locale]}</h1>
      <p className="plan-build__detail" key={`${stage.id}-${frame.detailIndex}`}>{detail}</p>
      <ol className="plan-build__steps" aria-label={locale === 'fa' ? 'مراحل ساخت برنامه' : 'Plan building steps'}>
        {PLAN_BUILD_STAGES.map((item, index) => {
          const state = index < frame.stageIndex ? 'is-done' : index === frame.stageIndex ? 'is-current' : 'is-upcoming'
          return (
            <li aria-current={index === frame.stageIndex ? 'step' : undefined} className={`plan-build__step ${state}`} key={item.id}>
              <span className="plan-build__mark"></span>
              <span>{item.label[locale]}</span>
            </li>
          )
        })}
      </ol>
      <div
        aria-valuemax={100}
        aria-valuemin={0}
        aria-valuenow={Math.round(frame.bar * 100)}
        aria-valuetext={`${stepLabel} ${formatNumber(frame.stageIndex + 1, locale)}. ${stage.title[locale]}`}
        className="sr-only"
        role="progressbar"
      />
      <p className="plan-build__pace">{planBuildPace(locale, frame)}</p>
    </div>
  )
}
