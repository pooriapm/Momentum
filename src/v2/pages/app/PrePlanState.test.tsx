import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import type { AppLocale } from '../../../platform/i18n/catalog'
import type { AccountDashboardView } from '../../data/repository'
import { PrePlanState } from './PrePlanState'

vi.mock('../../own-ai/own-ai-plan', async (original) => ({
  ...await original<typeof import('../../own-ai/own-ai-plan')>(),
  loadOwnAiPrompt: vi.fn(async () => ({
    version: 'own-ai-prompt/1.0.0',
    file_name: 'momentum-plan.json',
    prompt: 'PROMPT TEXT',
    targets: { calories: 1570, protein_g: 130, training_days_per_week: 3, meals_per_day: 3 },
  })),
}))

const account: AccountDashboardView = {
  plan: null,
  onboardingStatus: 'complete',
  automationBlockReason: null,
  countryCode: 'IR',
  aiPlanAccess: { state: 'disabled', reason: 'feature_switch_off' },
  entitlementStatus: 'none',
} as unknown as AccountDashboardView

function renderState(overrides: Partial<AccountDashboardView> = {}, locale: AppLocale = 'en') {
  return render(<QueryClientProvider client={new QueryClient()}><PrePlanState account={{ ...account, ...overrides }} locale={locale} /></QueryClientProvider>)
}

describe('PrePlanState', () => {
  it('goes straight to building the plan once the questions are answered', async () => {
    renderState()
    expect(await screen.findByRole('button', { name: 'Copy the text' }, { timeout: 5_000 })).toBeInTheDocument()
    expect(screen.queryByText(/membership|payment/i)).not.toBeInTheDocument()
  })

  it('asks for the questions first', () => {
    renderState({ onboardingStatus: 'started' })
    expect(screen.getByRole('link', { name: 'Continue' })).toHaveAttribute('href', '/en/onboarding')
    expect(screen.queryByRole('button', { name: 'Copy the text' })).not.toBeInTheDocument()
  })

  it('never offers a plan after a safety stop', () => {
    renderState({ onboardingStatus: 'automation_blocked', automationBlockReason: 'high_risk_condition' })
    expect(screen.getByRole('heading', { name: 'This plan is not right for you' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /continue/i })).not.toBeInTheDocument()
  })

  it('says why nothing is built after permission is withdrawn, without blaming health answers', () => {
    renderState({ onboardingStatus: 'automation_blocked', automationBlockReason: 'health_consent_withdrawn' })
    expect(screen.getByRole('heading', { name: 'You withdrew permission' })).toBeInTheDocument()
    expect(screen.queryByText(/doctor/i)).not.toBeInTheDocument()
  })
})
