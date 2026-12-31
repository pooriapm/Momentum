import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, within } from '@testing-library/react'
import i18n from 'i18next'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { demoPlan } from '../../data/demo'
import type { MomentumPlanView } from '../../data/types'
import { TODAY_GENERATION_WAIT_MS } from './today-state'
import { TodayPage } from './TodayPage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

const online = vi.mocked(useOnlineStatus)

function planFixture(overrides: Partial<MomentumPlanView> = {}): MomentumPlanView {
  return structuredClone({ ...demoPlan, ...overrides })
}

function renderToday(
  props: Partial<ComponentProps<typeof TodayPage>> = {},
) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <I18nProvider>
      <QueryClientProvider client={client}>
        <TodayPage locale="en" plan={planFixture()} preview {...props} />
      </QueryClientProvider>
    </I18nProvider>,
  )
}

describe('TodayPage inventory states', () => {
  beforeEach(async () => {
    online.mockReturnValue(true)
    sessionStorage.clear()
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('TODAY-01 has one way into the workout, one next meal and one check-in', () => {
    renderToday()
    expect(screen.getByRole('heading', { name: 'Day 11 of 30' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Go to workout' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: 'Go to workout' })).toHaveAttribute('href', '/en/app/workout?preview=1')
    expect(document.querySelectorAll('.next-meal')).toHaveLength(1)
    expect(screen.getAllByRole('button', { name: /daily check-in/i })).toHaveLength(1)
  })

  it('opens the check-in from its one button', async () => {
    renderToday()
    fireEvent.click(screen.getByRole('button', { name: 'Daily check-in' }))
    // The check-in sheet is lazy-loaded; a busy machine can take longer than the 1s default.
    expect(await screen.findByRole('heading', { name: 'Daily check-in' }, { timeout: 5_000 })).toBeInTheDocument()
  })

  it('shows a today-shaped skeleton while the plan is still loading', () => {
    renderToday({ plan: null, loading: true })
    expect(screen.getByLabelText('Loading today')).toHaveAttribute('aria-busy', 'true')
    expect(screen.getByText('Setting up today…')).toBeInTheDocument()
    expect(document.querySelectorAll('.today-skeleton__block').length).toBeGreaterThan(5)
    expect(screen.queryByRole('heading', { name: 'No plan yet' })).not.toBeInTheDocument()
  })

  it('TODAY-02 renders a rest day without failure styling', () => {
    renderToday({ plan: planFixture({ workout: null }) })
    expect(screen.getByRole('heading', { name: 'Rest day' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Go to workout' })).not.toBeInTheDocument()
    expect(screen.queryByText(/failed/i)).not.toBeInTheDocument()
  })

  it('TODAY-03 points a missing plan at setup', () => {
    renderToday({ plan: null })
    expect(screen.getByRole('heading', { name: 'No plan yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /build a plan/i })).toHaveAttribute('href', '/en/app/build-plan')
  })

  it('TODAY-04 shows the monthly generation wait, allows leaving, and times out with retry', async () => {
    vi.useFakeTimers()
    const onRetry = vi.fn()
    renderToday({ surface: 'preparing', onRetry })
    expect(screen.getByText(/we're looking through what works for you/i)).toBeInTheDocument()
    expect(screen.getByText(/you can leave this page and come back/i)).toBeInTheDocument()
    await vi.advanceTimersByTimeAsync(TODAY_GENERATION_WAIT_MS)
    expect(screen.getByText(/the plan is not ready yet/i)).toBeInTheDocument()
    fireEvent.click(screen.getByText('Try again'))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })

  it('TODAY-05 and TODAY-06 complete a meal, move to the next one, and allow undo', () => {
    renderToday()
    const next = () => document.querySelector('.next-meal h3')?.textContent
    const undo = () => screen.getAllByRole('button', { name: /^Undo / })
    const before = next()
    const settled = undo().length
    fireEvent.click(screen.getByRole('button', { name: 'I ate this' }))
    expect(next()).not.toBe(before)
    expect(undo()).toHaveLength(settled + 1)
    fireEvent.click(undo()[settled]!)
    expect(next()).toBe(before)
  })

  it('TODAY-07 shows a cached offline plan with last-sync time and locked logging', () => {
    renderToday({ surface: 'offline', lastSyncedAt: '2026-08-17T08:42:00.000Z' })
    expect(screen.getByText(/you’re offline/i)).toBeInTheDocument()
    expect(screen.getByText(/last synced/i)).toBeInTheDocument()
    expect(screen.getByText(/logging opens again when you reconnect/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I ate this' })).toBeDisabled()
    expect(screen.getAllByRole('button', { name: /daily check-in/i })[0]).toBeDisabled()
  })

  it('TODAY-08 disables mutations on stale plan data', () => {
    renderToday({ surface: 'stale' })
    expect(screen.getByText(/this copy may be out of date/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I ate this' })).toBeDisabled()
  })

  it('TODAY-09 keeps the stored plan safe on a recoverable load error', () => {
    const onRetry = vi.fn()
    renderToday({ surface: 'load-error', lastSyncedAt: '2026-08-17T08:42:00.000Z', onRetry })
    expect(screen.getByText(/your plan and entered values are kept/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'I ate this' })).toBeDisabled()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('TODAY-09 cold load error without a cached plan still retries', () => {
    const onRetry = vi.fn()
    renderToday({ plan: null, loadError: true, onRetry })
    expect(screen.getByRole('heading', { name: /today’s plan could not be loaded/i })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /continue setup/i })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('TODAY-10 pauses training without streak pressure', () => {
    renderToday({ surface: 'safety' })
    expect(screen.getByRole('heading', { name: 'Rest today' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /go to workout/i })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /view safety guidance/i })).toHaveAttribute('href', '/en/safety')
  })

  it('TODAY-11 and TODAY-12 open the quiet check-in and confirm a saved log', async () => {
    renderToday()
    fireEvent.click(screen.getAllByRole('button', { name: /daily check-in/i })[0]!)
    expect(await screen.findByRole('heading', { name: 'Daily check-in' })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText(/sleep last night/i), { target: { value: '7.5' } })
    fireEvent.click(screen.getByRole('button', { name: /save check-in/i }))
    expect(await screen.findByRole('button', { name: 'Check-in saved' })).toBeInTheDocument()
  })

  it('remembers today’s check-in and its safety answer after a reload', () => {
    const { unmount } = renderToday({ plan: planFixture({ checkInToday: { safetyLevel: 'normal' } }) })
    expect(screen.getByRole('button', { name: 'Check-in saved' })).toBeEnabled()
    expect(screen.queryByRole('heading', { name: 'Rest today' })).not.toBeInTheDocument()
    unmount()
    renderToday({ plan: planFixture({ checkInToday: { safetyLevel: 'urgent' } }) })
    expect(screen.getByRole('heading', { name: 'Rest today' })).toBeInTheDocument()
    // Training pauses; checking in again and logging water stay open.
    expect(screen.getByRole('button', { name: 'Check-in saved' })).toBeEnabled()
    expect(screen.getByRole('button', { name: 'One glass' })).toBeEnabled()
  })

  it('EXEC-01 and EXEC-03 keep meal selection, details, and substitution on Today', async () => {
    renderToday()
    const strip = document.querySelector('.meal-option-strip')
    expect(strip).not.toBeNull()
    const options = within(strip as HTMLElement).getAllByRole('button')
    const name = options[1]!.querySelector('strong')!.textContent!
    fireEvent.click(options[1]!)
    expect(screen.getByRole('heading', { name })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Recipe' }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(document.getElementById('meal-detail-title')).toBeTruthy()
  })
  it('focuses invalid daily check-in values and identifies the weight unit', async () => {
    renderToday()
    fireEvent.click(screen.getByRole('button', { name: /daily check-in/i }))
    const sleep = await screen.findByLabelText(/sleep last night/i)
    expect(screen.getByLabelText(/weight today in kg/i)).toBeInTheDocument()
    fireEvent.change(sleep, { target: { value: '25' } })
    fireEvent.click(screen.getByRole('button', { name: /save check-in/i }))
    expect(await screen.findByText('Enter sleep hours between 0 and 24.')).toBeInTheDocument()
    expect(sleep).toHaveAttribute('aria-invalid', 'true')
  })

})
