import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import i18n from 'i18next'
import type { ComponentProps } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { demoPlan } from '../../data/demo'
import type { MomentumPlanView } from '../../data/types'
import { PLAN_SHOPPING_KEY } from './plan-state'
import { PlanPage } from './PlanPage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

const online = vi.mocked(useOnlineStatus)

function planFixture(overrides: Partial<MomentumPlanView> = {}): MomentumPlanView {
  return structuredClone({ ...demoPlan, ...overrides })
}

function renderPlan(props: Partial<ComponentProps<typeof PlanPage>> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <I18nProvider>
      <QueryClientProvider client={client}>
        <PlanPage locale="en" plan={planFixture()} preview {...props} />
      </QueryClientProvider>
    </I18nProvider>,
  )
}

describe('PlanPage inventory states', () => {
  beforeEach(async () => {
    online.mockReturnValue(true)
    sessionStorage.clear()
    localStorage.clear()
    await i18n.changeLanguage('en')
  })

  afterEach(() => {
    localStorage.clear()
  })

  it('PLAN-01 opens on today in the month', () => {
    renderPlan()
    expect(screen.getByRole('radio', { name: 'Days' })).toHaveAttribute('aria-checked', 'true')
    const today = document.querySelector('.plan-month__day[aria-current="date"]')
    expect(today).toHaveAttribute('aria-pressed', 'true')
    expect(screen.getByRole('heading', { name: 'Today' })).toBeInTheDocument()
    expect(document.querySelectorAll('.plan-month__day')).toHaveLength(30)
  })

  it('PLAN-02 shows the chosen day with its meals and training', () => {
    renderPlan()
    const other = [...document.querySelectorAll<HTMLButtonElement>('.plan-month__day.is-training:not([aria-pressed="true"])')].at(-1)!
    fireEvent.click(other)
    expect(other).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByRole('heading', { name: 'Today' })).not.toBeInTheDocument()
    expect(document.querySelectorAll('.plan-day__meals li').length).toBeGreaterThan(2)
    expect(screen.queryByRole('link', { name: 'Log it on Today' })).not.toBeInTheDocument()
  })

  it('PLAN-03 marks training days and lists the exercises', () => {
    renderPlan()
    expect(screen.getByText('A tall line is a training day, 13 in this period')).toBeInTheDocument()
    expect(document.querySelectorAll('.plan-month__day.is-training')).toHaveLength(13)
    expect(screen.getByRole('heading', { name: 'Lower-body strength' })).toBeInTheDocument()
    expect(screen.getByText(/12 kg dumbbell/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /how to do goblet squat/i })).toBeInTheDocument()
  })

  it('PLAN-04 shows what to buy this week, and a tick lowers the whole-plan amount', async () => {
    renderPlan({ initialSegment: 'grocery' })
    const chicken = () => screen.getByRole('button', { name: /chicken breast/i })
    const grams = () => Number(/([\d,]+) g$/.exec(chicken().textContent ?? '')?.[1]?.replace(',', ''))
    expect(screen.getByRole('radio', { name: 'This week' })).toHaveAttribute('aria-checked', 'true')
    const week = grams()
    fireEvent.click(screen.getByRole('radio', { name: 'Whole plan' }))
    const whole = grams()
    fireEvent.click(screen.getByRole('radio', { name: 'This week' }))
    fireEvent.click(chicken())
    expect(await screen.findByRole('button', { name: /chicken breast.*enough until/i })).toHaveAttribute('aria-pressed', 'true')
    fireEvent.click(screen.getByRole('radio', { name: 'Whole plan' }))
    expect(week).toBeGreaterThan(0)
    expect(grams()).toBe(whole - week)
  })

  it('PLAN-04 keeps the device-only checklist when the plan has no ingredients', () => {
    const days = demoPlan.days?.map((day) => ({ ...day, meals: day.meals.map((slot) => ({ ...slot, options: slot.options.map((option) => ({ ...option, ingredients: [] })) })) }))
    renderPlan({ initialSegment: 'grocery', plan: planFixture({ days }) })
    expect(screen.getByText(/ticks stay on this device/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /chicken breast/i }))
    expect(localStorage.getItem(PLAN_SHOPPING_KEY)).toContain('protein-0')
  })

  it('PLAN-06 does not show the version trace on the plan', () => {
    renderPlan()
    expect(screen.queryByRole('heading', { name: /version trace/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /compare with previous version/i })).not.toBeInTheDocument()
    expect(screen.queryByText(/v2 · cycle 2/i)).not.toBeInTheDocument()
  })

  it('PLAN-07 points a missing plan at one setup action', () => {
    renderPlan({ plan: null })
    expect(screen.getByRole('heading', { name: 'No plan yet' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /build a plan/i })).toHaveAttribute('href', '/en/app/build-plan')
  })

  it('PLAN-08 shows a month-shaped loading skeleton', () => {
    renderPlan({ surface: 'loading' })
    expect(screen.getByLabelText('Loading plan')).toHaveAttribute('aria-busy', 'true')
    expect(document.querySelectorAll('.plan-skeleton-day').length).toBe(28)
  })

  it('PLAN-09 shows a cached offline plan with its age', () => {
    renderPlan({ surface: 'offline', lastSyncedAt: '2026-08-17T08:42:00.000Z' })
    expect(screen.getByText(/you are seeing the saved copy from/i)).toBeInTheDocument()
    expect(document.querySelectorAll('.plan-day__meals li').length).toBeGreaterThan(2)
  })

  it('PLAN-10 keeps the cached plan readable on a recoverable load error', () => {
    const onRetry = vi.fn()
    renderPlan({ surface: 'error', lastSyncedAt: '2026-08-17T08:42:00.000Z', onRetry })
    expect(screen.getByText(/you are seeing the saved copy from/i)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lower-body strength' })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /try again/i }))
    expect(onRetry).toHaveBeenCalled()
  })

  it('PLAN-11 opens a meal with its recipe', async () => {
    renderPlan()
    fireEvent.click(screen.getByRole('button', { name: /saffron chicken/i }))
    expect(await screen.findByRole('dialog')).toBeInTheDocument()
    expect(document.getElementById('meal-detail-title')).toHaveTextContent(/saffron chicken/i)
    expect(screen.queryByText(/provenance/i)).not.toBeInTheDocument()
  })

  it('PLAN-12 spells out sets, reps and rest', () => {
    renderPlan()
    expect(document.querySelector('.plan-day .exercise-list')).toHaveTextContent(/Goblet squat4 × 8, 90s rest/)
  })

  it('leads to the next plan only near the end of the period', () => {
    const { unmount } = renderPlan()
    expect(screen.queryByRole('link', { name: /build the next plan/i })).not.toBeInTheDocument()
    unmount()
    const days = demoPlan.days!.slice(0, 13)
    renderPlan({ plan: planFixture({ days }) })
    expect(screen.getByRole('link', { name: /build the next plan/i })).toHaveAttribute('href', '/en/app/build-plan')
  })

  it('uses Persian digits for dates and exercise doses', () => {
    renderPlan({ locale: 'fa' })
    expect(screen.getByText(/خط بلند یعنی تمرین، ۱۳ روز/)).toBeInTheDocument()
    const day = document.querySelector('.plan-day')?.textContent ?? ''
    expect(day).toContain('اسکوات جام')
    expect(day).toContain('۴ ست')
    expect(day).toContain('هر طرف')
    expect(day).not.toMatch(/[0-9]/)
  })
})

describe('Plan grocery completion', () => {
  it('PLAN-04 share action is available without a network', () => {
    online.mockReturnValue(false)
    renderPlan({ initialSegment: 'grocery', surface: 'offline' })
    expect(screen.getByRole('button', { name: /share list/i })).toBeEnabled()
  })
  it('uses a Jalali day number on a Persian plan', () => {
    renderPlan({ locale: 'fa' })
    expect(document.querySelector('.plan-month__day[aria-pressed="true"]')?.textContent).toMatch(/[۰-۹]/)
  })

})
