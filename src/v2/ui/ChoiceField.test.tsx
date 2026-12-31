import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import { ChoiceField, MultiChoiceField } from './ChoiceField'

const options = [{ value: '1', label: 'Monday' }, { value: '3', label: 'Wednesday' }]

describe('choice fields', () => {
  it('names the question, marks the answer and reports a new one', () => {
    const onChange = vi.fn()
    render(<ChoiceField error="This answer is needed" label="Which day?" onChange={onChange} options={options} value="1" />)
    const group = screen.getByRole('radiogroup', { name: 'Which day?' })
    expect(group).toHaveAccessibleDescription('This answer is needed')
    expect(screen.getByRole('radio', { name: 'Monday' })).toBeChecked()
    fireEvent.click(screen.getByRole('radio', { name: 'Wednesday' }))
    expect(onChange).toHaveBeenCalledWith('3')
  })

  it('adds and removes answers, and keeps the empty answer apart', () => {
    const onChange = vi.fn()
    const onNone = vi.fn()
    render(<MultiChoiceField label="Days" noneLabel="Not training" onChange={onChange} onNone={onNone} options={options} values={['3']} />)
    fireEvent.click(screen.getByRole('checkbox', { name: 'Monday' }))
    expect(onChange).toHaveBeenLastCalledWith(['1', '3'])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Wednesday' }))
    expect(onChange).toHaveBeenLastCalledWith([])
    fireEvent.click(screen.getByRole('checkbox', { name: 'Not training' }))
    expect(onNone).toHaveBeenCalledOnce()
  })
})
