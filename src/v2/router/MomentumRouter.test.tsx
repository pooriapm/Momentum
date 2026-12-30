import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { updateUiState } from '../../lib/ui-state'
import { RootLocaleRedirect } from './MomentumRouter'

vi.mock('../../platform/config/runtime', async (original) => {
  const actual = await original<typeof import('../../platform/config/runtime')>()
  return { runtimeConfig: { ...actual.runtimeConfig, supabaseUrl: 'https://test.supabase.co' } }
})

describe('root locale redirect', () => {
  beforeEach(() => {
    localStorage.clear()
    window.history.replaceState({}, '', '/')
  })

  it('opens in Persian whatever the browser language is', () => {
    render(<RootLocaleRedirect />)
    expect(window.location.pathname).toBe('/fa')
  })

  it('keeps the language someone picked before', () => {
    updateUiState({ locale: 'en' })
    render(<RootLocaleRedirect />)
    expect(window.location.pathname).toBe('/en')
  })

  it('opens the app for someone who is signed in on this device', () => {
    localStorage.setItem('sb-test-auth-token', JSON.stringify({ refresh_token: 'r', user: { id: 'u1' } }))
    render(<RootLocaleRedirect />)
    expect(window.location.pathname).toBe('/fa/app/today')
  })

  it('ignores a damaged saved session', () => {
    localStorage.setItem('sb-test-auth-token', '{broken')
    render(<RootLocaleRedirect />)
    expect(window.location.pathname).toBe('/fa')
  })
})
