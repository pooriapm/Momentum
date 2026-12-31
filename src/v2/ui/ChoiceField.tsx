import { useId, type ReactNode } from 'react'
import { RequiredMark } from './FormControls'

export interface ChoiceOption {
  value: string
  label: string
}

interface ChoiceShellProps {
  children: ReactNode
  error?: string
  guide?: ReactNode
  /** Puts the answers beside the question, for short pairs such as yes and no. */
  inline?: boolean
  label: string
  required?: boolean
  role: 'radiogroup' | 'group'
}

function ChoiceShell({ children, error, guide, inline, label, required, role }: ChoiceShellProps) {
  const id = useId()
  return (
    <div
      aria-describedby={error ? `${id}-error` : undefined}
      aria-labelledby={`${id}-label`}
      className={`choice-field${inline ? ' choice-field--inline' : ''}${error ? ' has-error' : ''}`}
      role={role}
    >
      <div className="choice-field__label">
        <span id={`${id}-label`}>{label}</span>
        {required ? <RequiredMark /> : null}
        {guide}
      </div>
      <div className="choice-field__options">{children}</div>
      {error ? <span className="orbit-field__error" id={`${id}-error`} role="alert">{error}</span> : null}
    </div>
  )
}

/** One answer out of a few, all of them in view. */
export function ChoiceField({ onChange, options, value, ...shell }: Omit<ChoiceShellProps, 'children' | 'role'> & {
  onChange: (value: string) => void
  options: readonly ChoiceOption[]
  value: string
}) {
  const name = useId()
  return (
    <ChoiceShell {...shell} role="radiogroup">
      {options.map((option) => (
        <label className="choice-chip choice-field__option" key={option.value}>
          <input checked={option.value === value} name={name} onChange={() => onChange(option.value)} required={shell.required} type="radio" value={option.value} />
          <span>{option.label}</span>
        </label>
      ))}
    </ChoiceShell>
  )
}

/** Any number of answers. `noneLabel` adds an answer that clears the others. */
export function MultiChoiceField({ noneLabel, noneSelected, onChange, onNone, options, values, ...shell }: Omit<ChoiceShellProps, 'children' | 'role'> & {
  noneLabel?: string
  noneSelected?: boolean
  onChange: (values: string[]) => void
  onNone?: () => void
  options: readonly ChoiceOption[]
  values: readonly string[]
}) {
  return (
    <ChoiceShell {...shell} role="group">
      {options.map((option) => {
        const checked = values.includes(option.value)
        return (
          <label className="choice-chip choice-field__option" key={option.value}>
            <input
              checked={checked}
              onChange={() => onChange(checked ? values.filter((item) => item !== option.value) : [...values, option.value].sort())}
              type="checkbox"
            />
            <span>{option.label}</span>
          </label>
        )
      })}
      {noneLabel && onNone ? (
        <label className="choice-chip choice-field__option">
          <input checked={Boolean(noneSelected)} onChange={onNone} type="checkbox" />
          <span>{noneLabel}</span>
        </label>
      ) : null}
    </ChoiceShell>
  )
}
