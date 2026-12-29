import { Minus, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { saveWater } from '../../checkins/repository'
import { localize, type MomentumPlanView } from '../../data/types'
import { formatEnergy, formatGrams, formatNumber } from '../../lib/format'
import { Button } from '../../ui/primitives'
import { Strokes } from '../../ui/Strokes'
import { strokesFor } from '../../ui/stroke-items'
import { Notice } from '../../ui/feedback'

const GLASS_ML = 250
const MAX_WATER_ML = 6000
const SYNC_DELAY_MS = 1000

/**
 * Today's water in glasses of 250 ml. Taps update at once and sync after a short pause.
 * Unlike the Android app, the website keeps no health data on the device: if a save fails,
 * the count returns to the last saved value and the member is told.
 */
export function WaterCard({
  locale,
  plan,
  preview,
  locked,
  onLoggedChange,
  onSaved,
}: {
  locale: AppLocale
  plan: MomentumPlanView
  preview: boolean
  locked: boolean
  onLoggedChange?: (ml: number) => void
  /** Called with the total the page should remember once this card is gone. */
  onSaved?: (ml: number) => void
}) {
  const fa = locale === 'fa'
  const goalMl = plan.water?.goalMl ?? 2500
  const [ml, setMl] = useState(plan.water?.loggedMl ?? 0)
  const [failed, setFailed] = useState(false)
  const savedMl = useRef(plan.water?.loggedMl ?? 0)
  const timer = useRef<number | undefined>(undefined)

  const pending = useRef<(() => void) | null>(null)

  // Leaving within the pause must not lose the last taps: send them right away.
  useEffect(() => {
    const flush = () => {
      window.clearTimeout(timer.current)
      pending.current?.()
    }
    const onHide = () => { if (document.visibilityState === 'hidden') flush() }
    document.addEventListener('visibilitychange', onHide)
    window.addEventListener('pagehide', flush)
    return () => {
      document.removeEventListener('visibilitychange', onHide)
      window.removeEventListener('pagehide', flush)
      flush()
    }
  }, [])
  useEffect(() => { onLoggedChange?.(ml) }, [ml, onLoggedChange])

  function change(glasses: number) {
    const next = Math.min(MAX_WATER_ML, Math.max(0, ml + glasses * GLASS_ML))
    if (next === ml) return
    setMl(next)
    setFailed(false)
    if (preview || !plan.localDate || !plan.timezone) return
    const localDate = plan.localDate
    const timezone = plan.timezone
    window.clearTimeout(timer.current)
    pending.current = () => {
      pending.current = null
      onSaved?.(next)
      saveWater(next, localDate, timezone)
        .then(() => { savedMl.current = next })
        .catch(() => {
          onSaved?.(savedMl.current)
          setMl(savedMl.current)
          setFailed(true)
        })
    }
    timer.current = window.setTimeout(() => pending.current?.(), SYNC_DELAY_MS)
  }

  const goalGlasses = Math.max(1, Math.round(goalMl / GLASS_ML))
  const glasses = Math.round(ml / GLASS_ML)
  const reached = ml >= goalMl
  return (
    <section className="water-card">
      <h2>{fa ? 'آب' : 'Water'}</h2>
      <p className="water-card__amount">
        <strong>{formatNumber(glasses, locale)}</strong>
        <span>{fa ? `از ${formatNumber(goalGlasses, locale)} لیوان` : `of ${goalGlasses} glasses`}</span>
      </p>
      <Strokes items={strokesFor(glasses, Math.max(goalGlasses, Math.min(glasses, 24)))} />
      <p className="water-card__ml">{fa ? `${formatNumber(ml, locale)} از ${formatNumber(goalMl, locale)} میلی‌لیتر` : `${formatNumber(ml, locale)} / ${formatNumber(goalMl, locale)} ml`}</p>
      {reached ? <p role="status">{fa ? 'هدف آب امروز کامل شد' : 'Today’s water goal is done'}</p> : null}
      {failed ? <Notice tone="error">{fa ? 'آب ذخیره نشد؛ دوباره امتحان کن.' : 'Water was not saved. Try again.'}</Notice> : null}
      <div className="water-card__actions">
        <Button disabled={locked || ml >= MAX_WATER_ML} icon={<Plus />} onClick={() => change(1)} variant="secondary">{fa ? 'یک لیوان' : 'One glass'}</Button>
        <Button aria-label={fa ? 'یک لیوان کمتر' : 'One glass less'} disabled={locked || ml === 0} icon={<Minus />} onClick={() => change(-1)} variant="secondary" />
      </div>
    </section>
  )
}

/** The plan's guide for eating out: what to order and roughly what it adds up to. */
export function EatingOutCard({ locale, plan }: { locale: AppLocale; plan: MomentumPlanView }) {
  const fa = locale === 'fa'
  const tips = plan.restaurantGuide ?? []
  if (tips.length === 0) return null
  return (
    <section className="eating-out-card">
      <h2>{fa ? 'بیرون غذا می‌خوری؟' : 'Eating out today?'}</h2>
      <p>{fa ? 'این گزینه‌ها با برنامه‌ات جور است.' : 'These choices fit your plan.'}</p>
      <div className="eating-out-card__list">
        {tips.map((tip, index) => (
          <details key={`${tip.title.en}-${index}`}>
            <summary>
              <span>{localize(tip.title, locale)}</span>
              <small>{formatEnergy(tip.calories, locale)} · {formatGrams(tip.protein, locale)}</small>
            </summary>
            <ul>{tip.orderInstructions.map((line, lineIndex) => <li key={lineIndex}>{localize(line, locale)}</li>)}</ul>
          </details>
        ))}
      </div>
    </section>
  )
}
