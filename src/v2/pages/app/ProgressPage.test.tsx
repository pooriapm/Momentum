import { fireEvent, render, screen } from '@testing-library/react'
import i18n from 'i18next'
import type { ComponentProps } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { demoPlan } from '../../data/demo'
import { ProgressPage } from './ProgressPage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

const online = vi.mocked(useOnlineStatus)

function renderProgress(props: Partial<ComponentProps<typeof ProgressPage>> = {}) {
  return render(
    <I18nProvider>
      <ProgressPage locale="en" plan={demoPlan} preview {...props} />
    </I18nProvider>,
  )
}

describe('ProgressPage inventory states', () => {
  beforeEach(async () => {
    online.mockReturnValue(true)
    await i18n.changeLanguage('en')
  })

  it('shows a progress-shaped skeleton while the month is loading', () => {
    renderProgress({ plan: null, surface: 'loading' })
    expect(screen.getByLabelText('Loading progress')).toHaveAttribute('aria-busy', 'true')
    expect(document.querySelectorAll('.progress-skeleton__metric')).toHaveLength(4)
    expect(screen.queryByLabelText('Loading')).not.toBeInTheDocument()
  })

  it('PROG-01 shows the available monthly-plan segments and a bold weekly report CTA', () => {
    renderProgress()
    expect(screen.getByText(/week 2 of 5/i)).toBeInTheDocument()
    expect(screen.getAllByRole('button', { name: /weekly report/i }).length).toBeGreaterThan(0)
    expect(screen.queryByText(/current streak/i)).not.toBeInTheDocument()
  })

  it('supports the fifth two-day segment of a complete 30-day plan', () => {
    const fifthWeekPlan = {
      ...demoPlan,
      progress: {
        ...demoPlan.progress,
        weeklySeries: [
          ...(demoPlan.progress.weeklySeries ?? []).map((point) => ({ ...point, partial: false })),
          { week: 5, workoutsCompleted: 1, workoutsPlanned: 1, mealsCompleted: 6, mealsPlanned: 8, energy: 7.5, adherence: 78, partial: true },
        ],
      },
    }
    renderProgress({ plan: fifthWeekPlan })
    expect(screen.getByText(/week 5 of 5/i)).toBeInTheDocument()
    expect(screen.getByText('Still going')).toBeInTheDocument()
  })

  it('PROG-02 says each week in words beside its strokes', () => {
    renderProgress()
    expect(screen.getByText('23 of 28 meals')).toBeInTheDocument()
    expect(screen.getByText('1 of 3 workouts')).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })

  it('PROG-03 is an empty state without judgment and with a weekly CTA', () => {
    renderProgress({
      plan: { ...demoPlan, progress: { ...demoPlan.progress, weeklyAdherence: 0, recentCheckIns: [], weeklySeries: undefined } },
      surface: 'empty',
    })
    expect(screen.getByRole('heading', { name: /nothing logged yet/i })).toBeInTheDocument()
    expect(screen.queryByText(/failed|behind|streak/i)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: /weekly report/i })).toBeInTheDocument()
  })

  it('PROG-04 shows a saved offline summary with last-sync time', () => {
    renderProgress({ surface: 'offline', lastSyncedAt: '2026-08-17T08:42:00.000Z' })
    expect(screen.getByText(/you are offline; this copy is from/i)).toBeInTheDocument()
  })

  it('PROG-05 and PROG-06 open the weekly report and keep the month unchanged', async () => {
    renderProgress()
    fireEvent.click(screen.getAllByRole('button', { name: /weekly report/i })[0]!)
    // The weekly sheet is lazy-loaded; a busy machine can take longer than the 1s default.
    expect(await screen.findByRole('heading', { name: 'Weekly check-in' }, { timeout: 5_000 })).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /save and calculate trend/i }))
    expect(await screen.findByText(/weekly check-in saved/i, {}, { timeout: 5_000 })).toBeInTheDocument()
    expect(screen.getAllByText(/this month’s plan stays as it was|carry on with the same plan/i).length).toBeGreaterThan(0)
  })

  it('PROG-07 leads to the next free plan in the last week, and only then', () => {
    const plan = { ...demoPlan, progress: { ...demoPlan.progress, entitlementStatus: 'none' as const } }
    const endingIn = (days: number) => ({
      ...plan,
      localDate: '2026-03-01',
      version: { ...plan.version!, validTo: new Date(Date.parse('2026-03-01') + days * 86_400_000).toISOString().slice(0, 10) },
    })
    const { unmount } = renderProgress({ plan: endingIn(5) })
    expect(screen.getByRole('link', { name: /build next month’s plan/i })).toHaveAttribute('href', '/en/app/build-plan')
    expect(screen.queryByText(/membership/i)).not.toBeInTheDocument()
    unmount()
    renderProgress({ plan: endingIn(20) })
    expect(screen.queryByRole('link', { name: /build next month/i })).not.toBeInTheDocument()
  })

  it('uses the account unit preference for weight without changing stored metric values', () => {
    renderProgress({ plan: { ...demoPlan, displayUnitSystem: 'us_customary' } })
    expect(screen.getAllByText(/160\.5 lb/i).length).toBeGreaterThan(0)
    expect(demoPlan.progress.currentWeight).toBe(72.8)
  })
  it('says which way the weight moved', () => {
    renderProgress()
    expect(screen.getByText('3.4 kg down')).toBeInTheDocument()
  })

})
