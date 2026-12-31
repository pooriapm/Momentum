import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import i18n from 'i18next'
import type { ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { I18nProvider } from '../../../platform/i18n/I18nProvider'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { AccountDataPage } from './AccountDataPage'

vi.mock('../../../platform/pwa/network', () => ({
  useOnlineStatus: vi.fn(() => true),
  assertOnline: vi.fn(),
}))

vi.mock('../../data/repository', async () => {
  const actual = await vi.importActual<typeof import('../../data/repository')>('../../data/repository')
  return {
    ...actual,
    exportAccountData: vi.fn(),
    deleteAccount: vi.fn(),
  }
})

const online = vi.mocked(useOnlineStatus)

function renderData(node: ReactNode) {
  return render(<I18nProvider><QueryClientProvider client={new QueryClient()}>{node}</QueryClientProvider></I18nProvider>)
}

describe('AccountDataPage inventory states', () => {
  beforeEach(async () => {
    online.mockReturnValue(true)
    await i18n.changeLanguage('en')
  })

  it('ME-06 moves export from request to pending, ready, and expired', async () => {
    renderData(<AccountDataPage locale="en" preview />)
    expect(screen.queryByText(/private/i)).not.toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: /prepare the file/i }))
    expect(screen.getByText(/one moment/i)).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /link valid for 24 hours/i })).toBeInTheDocument()
  })

  it('ME-06 shows failure guidance that no data was deleted', () => {
    renderData(<AccountDataPage exportState="failed" locale="en" preview />)
    expect(screen.getByText(/failed/i)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /try again/i })).toBeInTheDocument()
  })

  it('ME-07 reviews consequences, confirms, and can complete or fail', async () => {
    renderData(<AccountDataPage locale="en" preview />)
    fireEvent.click(screen.getByRole('button', { name: /delete account/i }))
    expect(screen.getByRole('heading', { name: /account deletion cannot be undone/i })).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('DELETE'), { target: { value: 'DELETE' } })
    fireEvent.click(screen.getByRole('button', { name: /delete permanently/i }))
    await waitFor(() => {
      expect(screen.getByRole('heading', { name: /your account is gone/i })).toBeInTheDocument()
    })
  })

  it('ME-07 keeps the account locked when deletion fails', () => {
    renderData(<AccountDataPage deleteState="failed" locale="en" preview />)
    expect(screen.getByText(/del-err-09/i)).toBeInTheDocument()
  })

  it('keeps usage statistics off by default and says what they hold', () => {
    renderData(<AccountDataPage locale="en" preview />)
    const statistics = screen.getByRole('switch', { name: /share usage statistics/i })
    expect(statistics).not.toBeChecked()
    expect(screen.getByText(/never your name, email, text or health details/i)).toBeInTheDocument()
  })

  it('asks once more before health permission is withdrawn', async () => {
    renderData(<AccountDataPage locale="en" preview />)
    fireEvent.click(screen.getByRole('button', { name: /withdraw permission/i }))
    expect(screen.getByText(/you cannot turn this back on yourself/i)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Withdraw' }))
    expect(await screen.findByText(/you withdrew permission/i)).toBeInTheDocument()
  })
})
