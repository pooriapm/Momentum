import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { WorkoutBlock } from '../data/types'
import { WorkoutLogger } from './WorkoutLogger'

const workout: WorkoutBlock = {
  id: 'plan-day-0', name: { fa: 'قدرت', en: 'Strength' }, focus: { fa: 'پا', en: 'Legs' },
  durationMinutes: 30, exercises: 1, exerciseItems: [{ fa: 'اسکوات', en: 'Squat' }], intensity: 'moderate',
  exerciseDetails: [{ key: 'squat', name: { fa: 'اسکوات', en: 'Squat' }, sets: 2, reps: '8', restSeconds: 90, substitution: null }],
}

function renderLogger(enabled = true) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const tree = (on: boolean) => (
    <QueryClientProvider client={client}>
      <WorkoutLogger enabled={on} locale="en" localDate="2026-08-09" preview workout={workout} />
    </QueryClientProvider>
  )
  const view = render(tree(enabled))
  return { setEnabled: (on: boolean) => view.rerender(tree(on)) }
}

async function start() {
  fireEvent.click(screen.getByRole('button', { name: /start workout/i }))
  await screen.findByRole('heading', { name: 'Set 1 of 2' })
}

async function logSet(weight: string, reps: string) {
  fireEvent.change(screen.getByLabelText('Weight (kg)'), { target: { value: weight } })
  fireEvent.change(screen.getByLabelText('Reps'), { target: { value: reps } })
  fireEvent.click(screen.getByRole('button', { name: 'Log set' }))
  await screen.findByRole('button', { name: 'Next set' })
}

describe('WorkoutLogger preview loop', () => {
  it('records a set, rests, and carries the numbers to the next one', async () => {
    renderLogger()
    await start()
    expect(screen.getByLabelText('Reps')).toHaveValue('8')
    await logSet('42.5', '7')
    expect(screen.getByRole('timer')).toHaveTextContent('1:30')
    fireEvent.click(screen.getByRole('button', { name: 'Just right' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Just right' })).toHaveAttribute('aria-pressed', 'true'))
    fireEvent.click(screen.getByRole('button', { name: 'Next set' }))
    expect(screen.getByRole('heading', { name: 'Set 2 of 2' })).toBeInTheDocument()
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue('42.5')
    expect(screen.getByText('42.5 kg, 7 reps')).toBeInTheDocument()
  })

  it('finishes after the last set', async () => {
    renderLogger()
    await start()
    await logSet('40', '8')
    fireEvent.click(screen.getByRole('button', { name: 'Next set' }))
    fireEvent.click(screen.getByRole('button', { name: 'Log set' }))
    fireEvent.click(await screen.findByRole('button', { name: 'Finish workout' }))
    expect(await screen.findByRole('heading', { name: 'Workout completed' })).toBeInTheDocument()
    expect(screen.getByText(/^2 sets logged/)).toBeInTheDocument()
  })

  it('opens a logged set again to correct it', async () => {
    renderLogger()
    await start()
    await logSet('40', '8')
    fireEvent.click(screen.getByRole('button', { name: 'Edit set 1' }))
    expect(await screen.findByRole('heading', { name: 'Set 1 of 2' })).toBeInTheDocument()
    expect(screen.getByLabelText('Weight (kg)')).toHaveValue('40')
  })

  it('locks when the connection is lost and keeps what was typed', async () => {
    const { setEnabled } = renderLogger()
    await start()
    fireEvent.change(screen.getByLabelText('Reps'), { target: { value: '6' } })
    setEnabled(false)
    expect(screen.getByLabelText('Reps')).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Log set' })).toBeDisabled()
    setEnabled(true)
    expect(screen.getByLabelText('Reps')).toHaveValue('6')
    expect(screen.getByRole('button', { name: 'Log set' })).toBeEnabled()
  })

  it('ends the workout on severe pain', async () => {
    renderLogger()
    await start()
    fireEvent.click(screen.getByRole('button', { name: 'Something hurts' }))
    const sheet = within(await screen.findByRole('dialog'))
    fireEvent.click(sheet.getByRole('button', { name: 'Knee' }))
    fireEvent.click(sheet.getByRole('button', { name: 'Severe' }))
    fireEvent.click(sheet.getByRole('button', { name: 'Log pain' }))
    expect(await screen.findByRole('heading', { name: 'You ended the workout early' })).toBeInTheDocument()
    expect(screen.getByText(/talk to a professional/i)).toBeInTheDocument()
  })

  it('offers to go lighter or end after milder pain', async () => {
    renderLogger()
    await start()
    fireEvent.click(screen.getByRole('button', { name: 'Something hurts' }))
    const sheet = within(await screen.findByRole('dialog'))
    fireEvent.change(sheet.getByLabelText('Somewhere else'), { target: { value: 'right ankle' } })
    fireEvent.click(sheet.getByRole('button', { name: 'Mild' }))
    fireEvent.click(sheet.getByRole('button', { name: 'Log pain' }))
    expect(await screen.findByText(/momentum does not diagnose/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Continue lighter' }))
    expect(screen.queryByText(/momentum does not diagnose/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Log set' })).toBeInTheDocument()
  })

  it('takes a reason in one tap, and closing the sheet changes nothing', async () => {
    renderLogger()
    await start()
    fireEvent.click(screen.getByRole('button', { name: 'End early' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: /close/i }))
    // The sheet slides away before it unmounts.
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument(), { timeout: 3000 })
    expect(screen.getByRole('button', { name: 'Log set' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'End early' }))
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Out of time' }))
    expect(await screen.findByRole('heading', { name: 'You ended the workout early' })).toBeInTheDocument()
  })
})
