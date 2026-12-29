import type { CSSProperties } from 'react'
import { Glass } from 'glisse'
import type { Stroke } from './stroke-items'
import './strokes.css'

interface StrokesProps {
  items: readonly Stroke[]
  /** Read out in place of the drawing; without it the strokes are decorative. */
  label?: string
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

/**
 * Momentum's own mark. A month is thirty strokes on a line, a day's water is ten, a workout's sets
 * are four: whatever is counted is drawn as strokes. Ink is behind you, saffron is now, the faint
 * ones are still to come, and a tall stroke is a training day.
 */
export function Strokes({ items, label, size = 'md', className = '' }: StrokesProps) {
  return (
    <span
      aria-hidden={label ? undefined : true}
      aria-label={label}
      className={`strokes strokes--${size} ${className}`.trim()}
      role={label ? 'img' : undefined}
    >
      {items.map((item, index) => <i className={`is-${item.state}${item.tall ? ' is-tall' : ''}`} key={index} />)}
    </span>
  )
}

interface MonthLineProps {
  /** 1-based day of the period that is today. */
  day: number
  days?: number
  /** 1-based training days: the tall strokes. */
  trainingDays?: readonly number[]
  /** The day under the lens; today when left out. */
  selected?: number
  /** With it the line is a slider: drag the lens or use the arrow keys. */
  onSelect?: (day: number) => void
  label: string
  /** What the chosen day is called, e.g. its date. */
  valueText?: string
  className?: string
}

/** The month on one line, with a lens of glass over the chosen day. */
export function MonthLine({ day, days = 30, trainingDays = [], selected = day, onSelect, label, valueText, className = '' }: MonthLineProps) {
  const training = new Set(trainingDays)
  const items: Stroke[] = Array.from({ length: days }, (_, index) => {
    const n = index + 1
    return { state: n < day ? 'done' : n === day ? 'now' : 'next', tall: training.has(n) }
  })
  return (
    <div
      className={`month-line${onSelect ? ' is-interactive' : ''} ${className}`.trim()}
      style={{ '--days': days, '--at': selected } as CSSProperties}
    >
      <Strokes items={items} label={onSelect ? undefined : label} size="lg" />
      <span aria-hidden="true" className="month-line__lens"><Glass className="month-line__glass" variant="clear" /></span>
      {onSelect ? (
        <input
          aria-label={label}
          aria-valuetext={valueText}
          max={days}
          min={1}
          onChange={(event) => onSelect(Number(event.currentTarget.value))}
          step={1}
          type="range"
          value={selected}
        />
      ) : null}
    </div>
  )
}
