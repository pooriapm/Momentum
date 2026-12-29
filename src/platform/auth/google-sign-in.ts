import { runtimeConfig } from '../config/runtime'
import { requireSupabase } from '../data/supabase'
import { assertOnline } from '../pwa/network'

const REQUEST_KEY = 'momentum.googleSignIn'
const REQUEST_MAX_AGE_MS = 10 * 60 * 1000
const NEW_ACCOUNT_WINDOW_MS = 10_000

interface GoogleRequest {
  nonce: string
  state: string
  startedAt: number
}

export type GoogleSignInFailure = 'cancelled' | 'failed'
export type GoogleSignInResult = 'new-account' | 'existing-account'

export class GoogleSignInError extends Error {
  readonly reason: GoogleSignInFailure

  constructor(reason: GoogleSignInFailure) {
    super(`google_sign_in_${reason}`)
    this.reason = reason
  }
}

function randomToken() {
  return Array.from(crypto.getRandomValues(new Uint8Array(32)), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value))
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('')
}

/**
 * Google returns the ID token to our own address, so its consent page names momentumfit.ir and no
 * client secret is involved. Google sees only the hash of the nonce; Supabase checks it against the original.
 */
export async function googleSignInUrl(locale: 'fa' | 'en') {
  assertOnline()
  const request: GoogleRequest = { nonce: randomToken(), state: randomToken(), startedAt: Date.now() }
  sessionStorage.setItem(REQUEST_KEY, JSON.stringify(request))
  const url = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  url.search = new URLSearchParams({
    client_id: runtimeConfig.googleClientId,
    redirect_uri: `${window.location.origin}/${locale}/auth/google`,
    response_type: 'id_token',
    scope: 'openid email profile',
    nonce: await sha256Hex(request.nonce),
    state: request.state,
    prompt: 'select_account',
    hl: locale,
  }).toString()
  return url.toString()
}

function takeRequest(): GoogleRequest | null {
  try {
    const raw = sessionStorage.getItem(REQUEST_KEY)
    sessionStorage.removeItem(REQUEST_KEY)
    return raw ? JSON.parse(raw) as GoogleRequest : null
  } catch {
    return null
  }
}

/** Finishes the sign-in with the address fragment Google returned. A request can be used once. */
export async function finishGoogleSignIn(fragment: string): Promise<GoogleSignInResult> {
  const answer = new URLSearchParams(fragment.replace(/^#/, ''))
  const request = takeRequest()
  if (!request || answer.get('state') !== request.state || Date.now() - request.startedAt > REQUEST_MAX_AGE_MS) {
    throw new GoogleSignInError('failed')
  }
  if (answer.get('error') === 'access_denied') throw new GoogleSignInError('cancelled')
  const token = answer.get('id_token')
  if (!token) throw new GoogleSignInError('failed')

  const { data, error } = await requireSupabase().auth.signInWithIdToken({
    provider: 'google',
    token,
    nonce: request.nonce,
  })
  if (error) throw error
  const { created_at: createdAt, last_sign_in_at: signedInAt } = data.user ?? {}
  return createdAt && signedInAt && Date.parse(signedInAt) - Date.parse(createdAt) < NEW_ACCOUNT_WINDOW_MS
    ? 'new-account'
    : 'existing-account'
}
