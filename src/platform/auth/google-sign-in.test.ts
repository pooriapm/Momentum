import { beforeEach, describe, expect, it, vi } from 'vitest'
import { finishGoogleSignIn, googleSignInUrl } from './google-sign-in'

const signInWithIdToken = vi.hoisted(() => vi.fn())
vi.mock('../config/runtime', () => ({ runtimeConfig: { googleClientId: 'client-1.apps.googleusercontent.com' } }))
vi.mock('../data/supabase', () => ({ requireSupabase: () => ({ auth: { signInWithIdToken } }) }))
vi.mock('../pwa/network', () => ({ assertOnline: vi.fn() }))

async function sha256(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

describe('Google sign-in', () => {
  beforeEach(() => {
    vi.useRealTimers()
    sessionStorage.clear()
    signInWithIdToken.mockReset()
    signInWithIdToken.mockResolvedValue({
      data: { user: { created_at: '2026-12-01T10:00:00Z', last_sign_in_at: '2026-12-29T10:00:00Z' } },
      error: null,
    })
  })

  it('sends Google the hashed nonce and Supabase the original', async () => {
    const url = new URL(await googleSignInUrl('fa'))
    expect(url.origin).toBe('https://accounts.google.com')
    expect(url.searchParams.get('client_id')).toBe('client-1.apps.googleusercontent.com')
    expect(url.searchParams.get('redirect_uri')).toBe(`${window.location.origin}/fa/auth/google`)
    expect(url.searchParams.get('response_type')).toBe('id_token')

    await expect(finishGoogleSignIn(`#state=${url.searchParams.get('state')}&id_token=token-1`)).resolves.toBe('existing-account')
    const sent = signInWithIdToken.mock.calls[0][0]
    expect(sent).toMatchObject({ provider: 'google', token: 'token-1' })
    expect(sent.nonce).not.toBe(url.searchParams.get('nonce'))
    expect(await sha256(sent.nonce)).toBe(url.searchParams.get('nonce'))
  })

  it('recognises a new account', async () => {
    signInWithIdToken.mockResolvedValue({
      data: { user: { created_at: '2026-12-29T10:00:00Z', last_sign_in_at: '2026-12-29T10:00:01Z' } },
      error: null,
    })
    const state = new URL(await googleSignInUrl('fa')).searchParams.get('state')
    await expect(finishGoogleSignIn(`#state=${state}&id_token=token-1`)).resolves.toBe('new-account')
  })

  it('rejects a foreign, repeated or old answer without calling Supabase', async () => {
    await googleSignInUrl('fa')
    await expect(finishGoogleSignIn('#state=other&id_token=token-1')).rejects.toMatchObject({ reason: 'failed' })

    const state = new URL(await googleSignInUrl('fa')).searchParams.get('state')
    await finishGoogleSignIn(`#state=${state}&id_token=token-1`)
    await expect(finishGoogleSignIn(`#state=${state}&id_token=token-1`)).rejects.toMatchObject({ reason: 'failed' })
    expect(signInWithIdToken).toHaveBeenCalledTimes(1)

    const late = new URL(await googleSignInUrl('fa')).searchParams.get('state')
    const now = Date.now()
    vi.spyOn(Date, 'now').mockReturnValueOnce(now + 11 * 60 * 1000)
    await expect(finishGoogleSignIn(`#state=${late}&id_token=token-1`)).rejects.toMatchObject({ reason: 'failed' })
    expect(signInWithIdToken).toHaveBeenCalledTimes(1)
  })

  it('tells a cancelled sign-in apart', async () => {
    const state = new URL(await googleSignInUrl('en')).searchParams.get('state')
    await expect(finishGoogleSignIn(`#state=${state}&error=access_denied`)).rejects.toMatchObject({ reason: 'cancelled' })
  })
})
