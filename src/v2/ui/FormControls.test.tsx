import { fireEvent, render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { Select } from './FormControls'

// Select is Glisse's pop-up button over the browser's own list, so keyboard and focus inside the
// list are the platform's. The wrapper's job: label it, keep disabled options, and hand on changes.
it('labels the native list, keeps disabled options and reports the chosen value', () => {
  const seen: string[] = []
  const onChange = vi.fn((event: { target: { value: string } }) => { seen.push(event.target.value) })
  render(<Select label="Location" value="home" onChange={onChange}>
    <option value="home">Home</option>
    <option value="gym" disabled>Gym</option>
    <option value="outdoor">Outdoors</option>
  </Select>)
  const select = screen.getByRole('combobox', { name: 'Location' }) as HTMLSelectElement
  expect(select.tagName).toBe('SELECT')
  expect(select.value).toBe('home')
  expect(screen.getByRole('option', { name: 'Gym' })).toBeDisabled()
  fireEvent.change(select, { target: { value: 'outdoor' } })
  expect(seen).toEqual(['outdoor'])
})
