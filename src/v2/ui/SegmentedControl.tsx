import type { ReactNode } from 'react'
import { SegmentedControl as GlassSegmentedControl } from 'glisse'

export interface SegmentedItem<T extends string> {
  value: T
  label: string
  icon?: ReactNode
}

interface SegmentedControlProps<T extends string> {
  /** Accessible name of the control. */
  label: string
  items: Array<SegmentedItem<T>>
  value: T
  onChange: (value: T) => void
  /** Prefix for the content ids; the content below uses `${idPrefix}-panel-${value}`. */
  idPrefix: string
  className?: string
}

// Switches between views of the same content (week/nutrition, chart/table). Two to four short
// labels; Glisse's iOS 26 segmented control, whose thumb lifts into a lens while held or dragged.
//
// Glisse 1.0.2 places the thumb left-to-right even on an RTL page, so on one the control is laid out
// LTR with the items reversed: it reads and drags exactly as a mirrored control would.
export function SegmentedControl<T extends string>({ label, items, value, onChange, idPrefix, className = '' }: SegmentedControlProps<T>) {
  const rtl = typeof document !== 'undefined' && document.documentElement.dir === 'rtl'
  return (
    <GlassSegmentedControl
      aria-controls={`${idPrefix}-panel-${value}`}
      aria-label={label}
      className={`segmented-control ${className}`.trim()}
      dir={rtl ? 'ltr' : undefined}
      items={(rtl ? [...items].reverse() : items).map((item) => ({
        value: item.value,
        label: item.icon ? <span className="segmented-control__label">{item.icon}{item.label}</span> : item.label,
      }))}
      onValueChange={(next) => onChange(next as T)}
      size="lg"
      value={value}
    />
  )
}
