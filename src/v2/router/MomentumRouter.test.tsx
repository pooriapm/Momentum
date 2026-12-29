import { render } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { updateUiState } from '../../lib/ui-state'
import { RootLocaleRedirect } from './MomentumRouter'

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
})
