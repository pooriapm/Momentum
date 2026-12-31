import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen } from '@testing-library/react'
import i18n from 'i18next'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { AccountSettingsPage } from './AccountSettingsPage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

function renderSettings(locale: 'en' | 'fa' = 'en') {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false }, mutations: { retry: false } } })
  return render(
    <I18nProvider>
      <QueryClientProvider client={client}>
        <AccountSettingsPage locale={locale} preview />
      </QueryClientProvider>
    </I18nProvider>,
  )
}

describe('AccountSettingsPage inventory states', () => {
  beforeEach(async () => {
    await i18n.changeLanguage('en')
  })

  it('ME-02 says the answers are for the next plan and saves only when something changed', async () => {
    renderSettings()
    expect(screen.getByRole('heading', { name: 'My answers' })).toBeInTheDocument()
    expect(screen.getByText(/this month’s plan stays as it is/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('radio', { name: 'Vegetarian' }))
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(await screen.findByText(/used in your next plan/i)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save' })).not.toBeInTheDocument()
  })

  it('keeps the training days and gives each its own time', () => {
    renderSettings()
    fireEvent.click(screen.getByRole('checkbox', { name: 'Friday' }))
    const days = [...document.querySelectorAll('.schedule-editor > li > strong')].map((day) => day.textContent)
    expect(days).toEqual(['Monday', 'Friday'])
    fireEvent.click(screen.getByRole('checkbox', { name: /not training/i }))
    expect(document.querySelector('.schedule-editor')).toBeNull()
  })

  it('names the answer that needs fixing', () => {
    renderSettings()
    fireEvent.change(screen.getByLabelText(/^name/i), { target: { value: '' } })
    fireEvent.click(screen.getByRole('button', { name: 'Save' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Enter your name')
  })

  it('shows a Persian sample in Persian, with the week starting on Saturday', async () => {
    await i18n.changeLanguage('fa')
    renderSettings('fa')
    expect(screen.getByDisplayValue('برنج، مرغ')).toBeInTheDocument()
    expect(screen.getByLabelText(/قد/)).toHaveValue('۱۷۰')
    const days = screen.getAllByRole('checkbox', { name: /شنبه$/ })
    expect(days[0]).toHaveAccessibleName('شنبه')
  })
})
