import type { User } from '@supabase/supabase-js'
import { render, screen } from '@testing-library/react'
import i18n from 'i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { AuthContext, type AuthContextValue } from '../../../platform/auth/auth-context'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { PricingPage } from './PricingPage'

function renderPricing(locale: AppLocale, authenticated = false) {
  const auth: AuthContextValue = {
    isConfigured: true,
    requestPasswordReset: vi.fn(),
    resendConfirmation: vi.fn(),
    session: null,
    signIn: vi.fn(),
    signOut: vi.fn(),
    signUp: vi.fn(),
    status: authenticated ? 'authenticated' : 'anonymous',
    updatePassword: vi.fn(),
    user: authenticated ? { id: '7df18aa8-d1d9-40aa-9326-22262d806db6', email: 'ava@example.com' } as User : null,
  }
  return render(
    <I18nProvider><AuthContext.Provider value={auth}><PricingPage locale={locale} /></AuthContext.Provider></I18nProvider>,
  )
}

describe('PricingPage while everything is free', () => {
  beforeEach(async () => { await i18n.changeLanguage('en') })

  it('offers the own-AI path for free and marks Momentum’s builder as coming soon', () => {
    const { container } = renderPricing('en')
    expect(screen.getByRole('heading', { name: 'With your own AI' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Start free' })).toHaveAttribute('href', '/en/auth/sign-up')
    expect(screen.getByText('Coming soon')).toBeInTheDocument()
    expect(container.querySelector('main')?.textContent).not.toMatch(/\$|USD|membership|gift/i)
  })

  it('sends a signed-in person straight to building', () => {
    renderPricing('en', true)
    expect(screen.getByRole('link', { name: 'Build my plan' })).toHaveAttribute('href', '/en/app/build-plan')
  })

  it('says the same in Persian', async () => {
    await i18n.changeLanguage('fa')
    renderPricing('fa')
    expect(screen.getByText('به زودی')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'شروع رایگان' })).toBeInTheDocument()
  })
})
