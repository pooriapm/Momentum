import { Minus, Plus } from 'lucide-react'
import {
  Button as GlassButton,
  Checkbox as GlassCheckbox,
  Input as GlassInput,
  Select as GlassSelect,
  Switch as GlassSwitch,
} from 'glisse'
import {
  Children,
  isValidElement,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type InputHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react'
import type { AppLocale } from '../../platform/i18n/catalog'
import { formatNumber } from '../lib/format'

// The wrappers keep the app's field API (label, hint, error, onChange with an event) and draw the
// control with Glisse. Glisse reports values, not events, so each change is handed on as an event
// whose target is the real element, already holding the new value.
function changeEvent<T extends HTMLElement>(element: T | null) {
  return { target: element, currentTarget: element } as unknown as ChangeEvent<T>
}

export function RequiredMark() {
  return <span aria-hidden="true" className="orbit-field__required">*</span>
}

interface FieldShellProps {
  controlId: string
  descriptionId?: string
  label: string
  hint?: string
  error?: string
  required?: boolean
  guide?: ReactNode
  children: ReactNode
}

function FieldShell({ controlId, descriptionId, label, hint, error, required, guide, children }: FieldShellProps) {
  return (
    <div className={`orbit-field ${error ? 'orbit-field--error' : ''}`}>
      <div className="orbit-field__label">
        <label htmlFor={controlId}>{label}</label>
        {required ? <RequiredMark /> : null}
        {guide}
      </div>
      {children}
      {error ? <span className="orbit-field__error" id={descriptionId} role="alert">{error}</span> : hint ? <span className="orbit-field__hint" id={descriptionId}>{hint}</span> : null}
    </div>
  )
}

interface InputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'size'> {
  label: string
  hint?: string
  error?: string
  guide?: ReactNode
}

export function Input({ label, hint, error, required, guide, value, defaultValue, onChange, className = '', ...props }: InputProps) {
  const generatedId = useId()
  const controlId = props.id ?? `input-${generatedId}`
  const descriptionId = error || hint ? `${controlId}-description` : undefined
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <FieldShell controlId={controlId} descriptionId={descriptionId} error={error} guide={guide} hint={hint} label={label} required={required}>
      <GlassInput
        {...props}
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        aria-required={required || undefined}
        className={`orbit-glass-input ${className}`.trim()}
        defaultValue={defaultValue == null ? undefined : String(defaultValue)}
        id={controlId}
        onValueChange={() => onChange?.(changeEvent(inputRef.current))}
        ref={inputRef}
        required={required}
        size="lg"
        value={value == null ? undefined : String(value)}
      />
    </FieldShell>
  )
}

function clampStepperValue(raw: string, min: number, max: number, fallback: number) {
  const n = Number(raw)
  if (!raw.trim() || !Number.isFinite(n)) return Math.min(max, Math.max(min, fallback))
  return Math.min(max, Math.max(min, Math.round(n)))
}

interface NumberStepperProps {
  decreaseLabel: string
  error?: string
  fallback?: number
  increaseLabel: string
  label: string
  locale: AppLocale
  guide?: ReactNode
  max: number
  min: number
  onChange: (value: string) => void
  required?: boolean
  step?: number
  value: string
}

export function NumberStepper({
  decreaseLabel,
  error,
  fallback,
  increaseLabel,
  label,
  locale,
  guide,
  max,
  min,
  onChange,
  required,
  step = 1,
  value,
}: NumberStepperProps) {
  const generatedId = useId()
  const controlId = `stepper-${generatedId}`
  const descriptionId = error ? `${controlId}-description` : undefined
  const count = clampStepperValue(value, min, max, fallback ?? min)
  // The new number slides in from the side it came from; nothing moves on first render.
  const [shown, setShown] = useState<{ value: number; direction: 'up' | 'down' | null }>({ value: count, direction: null })
  if (shown.value !== count) setShown({ value: count, direction: count > shown.value ? 'up' : 'down' })
  const atMin = count <= min
  const atMax = count >= max

  useEffect(() => {
    if (value !== String(count)) onChange(String(count))
  }, [count, onChange, value])

  function setCount(next: number) {
    const clamped = Math.min(max, Math.max(min, next))
    if (clamped === count && String(count) === value) return
    onChange(String(clamped))
  }

  function onKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'ArrowUp' || event.key === 'ArrowRight') {
      event.preventDefault()
      setCount(count + step)
    }
    if (event.key === 'ArrowDown' || event.key === 'ArrowLeft') {
      event.preventDefault()
      setCount(count - step)
    }
    if (event.key === 'Home') {
      event.preventDefault()
      setCount(min)
    }
    if (event.key === 'End') {
      event.preventDefault()
      setCount(max)
    }
  }

  return (
    <FieldShell controlId={controlId} descriptionId={descriptionId} error={error} guide={guide} label={label} required={required}>
      <div className="orbit-stepper">
        <GlassButton
          aria-label={decreaseLabel}
          className="orbit-stepper__button"
          disabled={atMin}
          icon={<Minus />}
          onClick={() => setCount(count - step)}
          size="lg"
        />
        <div
          aria-describedby={descriptionId}
          aria-invalid={Boolean(error) || undefined}
          aria-label={label}
          aria-required={required || undefined}
          aria-valuemax={max}
          aria-valuemin={min}
          aria-valuenow={count}
          aria-valuetext={formatNumber(count, locale)}
          className="orbit-stepper__value"
          id={controlId}
          onKeyDown={onKeyDown}
          role="spinbutton"
          tabIndex={0}
        >
          <span className={`orbit-stepper__digit${shown.direction ? ` is-${shown.direction}` : ''}`} key={count}>{formatNumber(count, locale)}</span>
        </div>
        <GlassButton
          aria-label={increaseLabel}
          className="orbit-stepper__button"
          disabled={atMax}
          icon={<Plus />}
          onClick={() => setCount(count + step)}
          size="lg"
        />
      </div>
    </FieldShell>
  )
}

interface SelectOption {
  disabled?: boolean
  label: string
  value: string
}

function isBlankPlaceholder(option: SelectOption) {
  return option.value === '' && /^[\s\-–—−]*$/.test(option.label)
}

function readSelectOptions(children: ReactNode): SelectOption[] {
  return Children.toArray(children).flatMap((child) => {
    if (!isValidElement<{ children?: ReactNode; disabled?: boolean; label?: string; value?: string }>(child)) return []
    if (child.type === 'optgroup') return readSelectOptions(child.props.children)
    if (child.type !== 'option') return []
    const value = child.props.value == null ? '' : String(child.props.value)
    const label = typeof child.props.children === 'string' || typeof child.props.children === 'number'
      ? String(child.props.children)
      : child.props.label ?? value
    const option = { disabled: Boolean(child.props.disabled), label, value }
    return isBlankPlaceholder(option) ? [] : [option]
  })
}

interface SelectProps extends Omit<SelectHTMLAttributes<HTMLSelectElement>, 'size' | 'multiple' | 'defaultValue'> {
  error?: string
  hint?: string
  guide?: ReactNode
  label: string
}

export function Select({
  children,
  disabled,
  error,
  guide,
  hint,
  id,
  label,
  onChange,
  required,
  value,
  className = '',
  ...props
}: SelectProps) {
  const generatedId = useId()
  const controlId = id ?? `select-${generatedId}`
  const descriptionId = error || hint ? `${controlId}-description` : undefined
  const selectRef = useRef<HTMLSelectElement>(null)
  const options = useMemo(() => readSelectOptions(children), [children])
  const selectedValue = value == null ? '' : String(value)
  const selected = options.some((option) => option.value === selectedValue)
  // Nothing chosen yet: an empty, unpickable first row keeps the field blank instead of showing the first option.
  const items = selected ? options : [{ value: '', label: '', disabled: true }, ...options]

  return (
    <FieldShell controlId={controlId} descriptionId={descriptionId} error={error} guide={guide} hint={hint} label={label} required={required}>
      <GlassSelect
        {...props}
        aria-describedby={descriptionId}
        aria-invalid={Boolean(error)}
        aria-required={required || undefined}
        className={`orbit-glass-select ${className}`.trim()}
        disabled={disabled}
        id={controlId}
        items={items}
        onValueChange={() => onChange?.(changeEvent(selectRef.current))}
        ref={selectRef}
        required={required}
        size="lg"
        value={selected ? selectedValue : ''}
      />
    </FieldShell>
  )
}

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label: string
  hint?: string
  error?: string
  guide?: ReactNode
}

export function Textarea({ label, hint, error, required, guide, ...props }: TextareaProps) {
  const generatedId = useId()
  const controlId = props.id ?? `textarea-${generatedId}`
  const descriptionId = error || hint ? `${controlId}-description` : undefined
  return (
    <FieldShell controlId={controlId} descriptionId={descriptionId} error={error} guide={guide} hint={hint} label={label} required={required}>
      <textarea {...props} aria-describedby={descriptionId} aria-invalid={Boolean(error)} aria-required={required || undefined} className="orbit-input orbit-textarea" id={controlId} required={required} />
    </FieldShell>
  )
}

interface CheckboxProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type' | 'children'> {
  label: ReactNode
  /** Secondary line under the label. */
  description?: ReactNode
  error?: string
  /** Extra content after the label, such as a policy link and its version. */
  children?: ReactNode
  /** row: a bordered row for settings and consent; plain: inline, for dense legal lines. */
  appearance?: 'row' | 'plain'
}

// A choice inside a form that is submitted. For a setting that applies the moment it changes, use Switch.
export function Checkbox({ label, description, error, children, appearance = 'row', className = '', id, required, checked, defaultChecked, onChange, ...props }: CheckboxProps) {
  const generatedId = useId()
  const errorId = error ? `${id ?? `check-${generatedId}`}-error` : undefined
  const inputRef = useRef<HTMLInputElement>(null)
  return (
    <label className={`orbit-check orbit-check--${appearance}${error ? ' has-error' : ''} ${className}`.trim()}>
      <GlassCheckbox
        {...props}
        aria-describedby={errorId}
        aria-invalid={Boolean(error) || undefined}
        aria-required={required || undefined}
        checked={checked}
        className="orbit-check__control"
        defaultChecked={defaultChecked}
        id={id}
        onCheckedChange={() => onChange?.(changeEvent(inputRef.current))}
        ref={inputRef}
        required={required}
      />
      <span className="orbit-check__text">
        <strong>{label}</strong>
        {children ? <>{' '}{children}</> : null}
        {description ? <small className="orbit-check__description">{description}</small> : null}
      </span>
      {error ? <small className="orbit-check__error" id={errorId}>{error}</small> : null}
    </label>
  )
}

interface SwitchProps {
  label: ReactNode
  description?: ReactNode
  checked?: boolean
  defaultChecked?: boolean
  disabled?: boolean
  className?: string
  id?: string
  /** Receives an event-like object whose target.checked is the new state. */
  onChange?: (event: { target: { checked: boolean }; currentTarget: { checked: boolean } }) => void
}

// A setting that takes effect immediately, with no Save button. Glisse's iOS switch, announced as on/off.
export function Switch({ label, description, className = '', checked, defaultChecked, disabled, id, onChange }: SwitchProps) {
  const generatedId = useId()
  const labelId = `switch-${generatedId}-label`
  const descriptionId = description ? `switch-${generatedId}-description` : undefined
  return (
    <div className={`orbit-switch ${disabled ? 'is-disabled' : ''} ${className}`.trim()}>
      <span className="orbit-switch__text">
        <strong id={labelId}>{label}</strong>
        {description ? <small id={descriptionId}>{description}</small> : null}
      </span>
      <GlassSwitch
        aria-describedby={descriptionId}
        aria-labelledby={labelId}
        checked={checked}
        defaultChecked={defaultChecked}
        disabled={disabled}
        id={id}
        onCheckedChange={(next) => onChange?.({ target: { checked: next }, currentTarget: { checked: next } })}
      />
    </div>
  )
}
