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
  onSaved,
}: {
  locale: AppLocale
  plan: MomentumPlanView
  preview: boolean
  locked: boolean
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
      <header className="today-section-head">
        <h2>{fa ? 'آب' : 'Water'}</h2>
        <p role="status">{fa ? `${formatNumber(glasses, locale)} از ${formatNumber(goalGlasses, locale)} لیوان` : `${glasses} of ${goalGlasses} glasses`}{reached ? (fa ? '، کافی است' : ', that’s enough') : ''}</p>
      </header>
      <div className="water-card__row">
        <Button aria-label={fa ? 'یک لیوان کمتر' : 'One glass less'} disabled={locked || ml === 0} icon={<Minus />} onClick={() => change(-1)} variant="secondary" />
        <Strokes items={strokesFor(glasses, Math.max(goalGlasses, Math.min(glasses, 24)))} />
        <Button aria-label={fa ? 'یک لیوان' : 'One glass'} disabled={locked || ml >= MAX_WATER_ML} icon={<Plus />} onClick={() => change(1)} variant="secondary" />
      </div>
      {failed ? <Notice tone="error">{fa ? 'آب ذخیره نشد. دوباره بزن' : 'Water was not saved. Try again'}</Notice> : null}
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
      <div className="eating-out-card__list">
        {tips.map((tip, index) => (
          <details key={`${tip.title.en}-${index}`}>
            <summary>
              <span>{localize(tip.title, locale)}</span>
              <small>{formatEnergy(tip.calories, locale)}{fa ? '، ' : ', '}{formatGrams(tip.protein, locale)} {fa ? 'پروتیین' : 'protein'}</small>
            </summary>
            <ul>{tip.orderInstructions.map((line, lineIndex) => <li key={lineIndex}>{localize(line, locale)}</li>)}</ul>
          </details>
        ))}
      </div>
    </section>
  )
}
