import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import type { AccountDashboardView } from '../../data/repository'
import { PrePlanState } from './PrePlanState'

const account: AccountDashboardView = {
  plan: null,
  onboardingStatus: 'complete',
  automationBlockReason: null,
  countryCode: 'IR',
  aiPlanAccess: { state: 'disabled', reason: 'feature_switch_off' },
  entitlementStatus: 'none',
} as unknown as AccountDashboardView

describe('PrePlanState', () => {
  it('leads to the own-AI path and marks Momentum’s own builder as coming soon', () => {
    render(<PrePlanState account={account} locale="en" />)
    expect(screen.getByRole('link', { name: 'Start' })).toHaveAttribute('href', '/en/app/build-plan')
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
    expect(screen.queryByText(/membership|payment/i)).not.toBeInTheDocument()
  })

  it('shows the badge in Persian', () => {
    render(<PrePlanState account={account} locale="fa" />)
    expect(screen.getByText('به زودی')).toBeInTheDocument()
  })

  it('asks for setup first', () => {
    render(<PrePlanState account={{ ...account, onboardingStatus: 'started' }} locale="en" />)
    expect(screen.getByRole('link', { name: 'Continue setup' })).toHaveAttribute('href', '/en/onboarding')
    expect(screen.queryByRole('link', { name: 'Start' })).not.toBeInTheDocument()
  })

  it('never offers a plan after a safety stop', () => {
    render(<PrePlanState account={{ ...account, onboardingStatus: 'automation_blocked' }} locale="en" />)
    expect(screen.getByText('A safer path for you')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /start|continue/i })).not.toBeInTheDocument()
  })
})
