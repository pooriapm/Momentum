import { act, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import App from './App'

vi.mock('../platform/config/runtime', () => ({
  runtimeConfig: {
    appEnvironment: 'test',
    hasSupabase: true,
    supabasePublishableKey: 'test-publishable-key',
    supabaseUrl: 'https://test.supabase.co',
  },
}))

vi.mock('../platform/data/supabase', () => {
  const client = {
    auth: {
      getSession: vi.fn().mockResolvedValue({ data: { session: null }, error: null }),
      onAuthStateChange: vi.fn(() => ({
        data: { subscription: { unsubscribe: vi.fn() } },
      })),
    },
  }
  return { supabase: client, requireSupabase: () => client }
})

// The PWA plugin's virtual module resolves to a non-file id that Vitest cannot load on Windows.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    needRefresh: [false, vi.fn()],
    offlineReady: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}))

describe('Momentum public product', () => {
  beforeEach(() => {
    window.history.replaceState({}, '', '/fa')
    localStorage.clear()
    window.dispatchEvent(new Event('online'))
  })

  it('renders the new Persian landing experience', async () => {
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: /یک ماه غذا و تمرین/ }, { timeout: 5_000 })).toBeInTheDocument()
    await waitFor(() => expect(document.documentElement).toHaveAttribute('lang', 'fa'))
    expect(document.documentElement).toHaveAttribute('dir', 'rtl')
    expect(document.querySelector('bdi[dir="ltr"]')).toHaveTextContent('Momentum')
    expect(screen.getAllByRole('link', { name: 'برنامه‌ام را بساز' })[0]).toHaveAttribute('href', '/fa/auth/sign-up')
    expect(screen.getAllByText(/سلامت عمومی/).length).toBeGreaterThan(0)
  })

  it('renders the English route in LTR', async () => {
    window.history.replaceState({}, '', '/en')
    render(<App />)

    expect(await screen.findByRole('heading', { level: 1, name: /a month of meals and workouts/i })).toBeInTheDocument()
    expect(document.documentElement).toHaveAttribute('lang', 'en')
    expect(document.documentElement).toHaveAttribute('dir', 'ltr')
  })

  it('keeps the product preview in memory and does not create local business state', async () => {
    window.history.replaceState({}, '', '/fa/app/today?preview=1')
    render(<App />)

    expect(await screen.findByRole('heading', { name: /روز ۱۱ از ۳۰/ }, { timeout: 5_000 })).toBeInTheDocument()
    expect(await screen.findByText(/این یک نمونه است و چیزی ذخیره نمی‌شود/)).toBeInTheDocument()
    expect(localStorage.getItem('momentum.appState')).toBeNull()
  })

  it('enables account creation when cloud configuration is present', async () => {
    window.history.replaceState({}, '', '/fa/auth/sign-up')
    render(<App />)

    expect(await screen.findByRole('button', { name: 'ساخت حساب' })).toBeEnabled()
    expect(screen.queryByText(/سرویس ابری این نسخه هنوز تنظیم نشده/)).not.toBeInTheDocument()
  })

  it('says that everything is free and what is coming soon', async () => {
    window.history.replaceState({}, '', '/fa/pricing')
    render(<App />)

    expect(await screen.findByRole('heading', { name: 'فعلا همه‌چیز رایگان است' })).toBeInTheDocument()
    expect(screen.getByText('به زودی')).toBeInTheDocument()
  })

  it('shows a floating offline state and confirms reconnection', async () => {
    Object.defineProperty(window, 'fetch', {
      configurable: true,
      value: vi.fn().mockResolvedValue({ ok: true }),
      writable: true,
    })
    // A browser that reports a disconnection also says so in navigator.onLine.
    const onLine = vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(true)
    render(<App />)

    await act(async () => {
      onLine.mockReturnValue(false)
      window.dispatchEvent(new Event('offline'))
    })
    expect(await screen.findByText('Momentum در حالت آفلاین اجرا می‌شود')).toBeInTheDocument()

    await act(async () => {
      onLine.mockReturnValue(true)
      window.dispatchEvent(new Event('online'))
    })
    expect(await screen.findByText('اتصال دوباره برقرار شد')).toBeInTheDocument()
    onLine.mockRestore()
  })
})
