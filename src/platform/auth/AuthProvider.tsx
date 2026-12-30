import type { Session } from '@supabase/supabase-js'
import { useQueryClient } from '@tanstack/react-query'
import {
  type PropsWithChildren,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { APP_CONFIG } from '../../config/app'
import { loadLegalDocumentVersions } from '../../config/legal'
import { runtimeConfig } from '../config/runtime'
import { requireSupabase, supabase } from '../data/supabase'
import { assertOnline } from '../pwa/network'
import { AuthContext, type AuthContextValue, type AuthStatus } from './auth-context'
import { subscribeForeignSessionExpiry } from './session-sync'
import { readStoredSession } from './stored-session'

export function AuthProvider({ children }: PropsWithChildren) {
  const queryClient = useQueryClient()
  const activeUserId = useRef<string | null>(null)
  const [session, setSession] = useState<Session | null>(null)
  const [status, setStatus] = useState<AuthStatus>(
    runtimeConfig.hasSupabase ? 'loading' : 'anonymous',
  )

  useEffect(() => {
    if (!supabase) {
      return
    }

    let active = true
    // Opening the app on a weak connection can fail to renew the token. The session is still saved
    // here, so the person stays signed in while supabase-js keeps trying.
    let renewing = false
    const keepStored = (next: Session | null) => {
      const kept = next ?? readStoredSession()
      renewing = !next && Boolean(kept)
      return kept
    }
    void supabase.auth.getSession().then(({ data }) => {
      if (!active) {
        return
      }
      const current = keepStored(data.session)
      activeUserId.current = current?.user.id ?? null
      setSession(current)
      setStatus(current ? 'authenticated' : 'anonymous')
    })

    const { data } = supabase.auth.onAuthStateChange((event, incoming) => {
      const wasRenewing = renewing
      const nextSession = event === 'SIGNED_OUT' ? null : keepStored(incoming)
      // Anything loaded without a valid token is asked for again.
      if (wasRenewing && incoming) void queryClient.invalidateQueries()
      const nextUserId = nextSession?.user.id ?? null
      if (activeUserId.current && activeUserId.current !== nextUserId) {
        queryClient.clear()
      }
      activeUserId.current = nextUserId
      setSession(nextSession)
      setStatus(nextSession ? 'authenticated' : 'anonymous')
    })

    const unsubscribeForeignExpiry = subscribeForeignSessionExpiry(() => {
      if (!active) return
      activeUserId.current = null
      setSession(null)
      setStatus('anonymous')
      queryClient.clear()
    })

    return () => {
      active = false
      data.subscription.unsubscribe()
      unsubscribeForeignExpiry()
    }
  }, [queryClient])

  const signIn = useCallback(async (email: string, password: string) => {
    assertOnline()
    const client = requireSupabase()
    const { error } = await client.auth.signInWithPassword({ email, password })
    if (error) {
      throw error
    }
    queryClient.clear()
  }, [queryClient])

  const signUp = useCallback(async (email: string, password: string, locale: 'fa' | 'en') => {
    assertOnline()
    const client = requireSupabase()
    const versions = await loadLegalDocumentVersions()
    const { data, error } = await client.auth.signUp({
      email,
      password,
      options: {
        data: {
          locale: locale === 'fa' ? 'fa-IR' : 'en-US',
          country_code: APP_CONFIG.homeCountry,
          terms_version: versions.terms,
          privacy_version: versions.privacy,
          health_consent_version: versions.health,
        },
        emailRedirectTo: `${window.location.origin}/${locale}/auth/verify`,
      },
    })
    if (error) {
      throw error
    }
    // With confirmations on, Supabase can answer a taken address with a placeholder user that has no identities.
    if (!data.session && data.user?.identities?.length === 0) {
      throw Object.assign(new Error('User already registered'), { code: 'user_already_exists' })
    }
    return data.session ? 'authenticated' : 'confirmation-required'
  }, [])

  const resendConfirmation = useCallback(async (email: string, locale: 'fa' | 'en') => {
    assertOnline()
    const client = requireSupabase()
    const { error } = await client.auth.resend({
      email,
      type: 'signup',
      options: { emailRedirectTo: `${window.location.origin}/${locale}/auth/verify` },
    })
    if (error) throw error
  }, [])

  const signOut = useCallback(async (options?: { scope?: 'local' | 'global' }) => {
    const client = requireSupabase()
    const { error } = await client.auth.signOut({ scope: options?.scope ?? 'global' })
    if (error) {
      throw error
    }
  }, [])

  const requestPasswordReset = useCallback(async (email: string, locale: 'fa' | 'en') => {
    assertOnline()
    const client = requireSupabase()
    const { error } = await client.auth.resetPasswordForEmail(email, {
      redirectTo: `${window.location.origin}/${locale}/auth/update-password`,
    })
    if (error) throw error
  }, [])

  const updatePassword = useCallback(async (password: string) => {
    assertOnline()
    const client = requireSupabase()
    const { error } = await client.auth.updateUser({ password })
    if (error) throw error
  }, [])

  const value = useMemo<AuthContextValue>(
    () => ({
      status,
      session,
      user: session?.user ?? null,
      isConfigured: runtimeConfig.hasSupabase,
      signIn,
      signUp,
      resendConfirmation,
      requestPasswordReset,
      updatePassword,
      signOut,
    }),
    [requestPasswordReset, resendConfirmation, session, signIn, signOut, signUp, status, updatePassword],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}
