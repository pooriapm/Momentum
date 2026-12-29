import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { classifyAuthError } from '../../../platform/auth/auth-errors'
import { finishGoogleSignIn, GoogleSignInError } from '../../../platform/auth/google-sign-in'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { PublicHeader } from '../../components/PublicChrome'
import { localizedPath } from '../../router/route-utils'
import { Notice } from '../../ui/feedback'
import './auth.css'

/** Where Google sends people back. */
export function GoogleReturnPage({ locale }: { locale: AppLocale }) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const queryClient = useQueryClient()
  const started = useRef(false)
  const [failure, setFailure] = useState('')

  useEffect(() => {
    if (started.current) return
    started.current = true
    const fragment = window.location.hash
    // The token must not stay in the address bar or the history.
    window.history.replaceState(window.history.state, '', window.location.pathname)
    void finishGoogleSignIn(fragment)
      .then((result) => {
        queryClient.clear()
        navigate(localizedPath(locale, result === 'new-account' ? '/onboarding' : '/app/today'), { replace: true })
      })
      .catch((cause: unknown) => {
        const kind = classifyAuthError(cause)
        setFailure(cause instanceof GoogleSignInError && cause.reason === 'cancelled'
          ? 'auth.googleCancelled'
          : kind === 'offline' ? 'auth.offline' : kind === 'rate_limited' ? 'auth.tooManyTries' : 'auth.googleFailed')
      })
  }, [locale, navigate, queryClient])

  return (
    <div className="public-page auth-page">
      <PublicHeader locale={locale} />
      <main className="auth-layout auth-layout--single">
        <div className="auth-sheet">
          <h1>{t('auth.googleTitle')}</h1>
          {failure ? (
            <div className="auth-verification-state">
              <Notice tone="error">{t(failure)}</Notice>
              <Link className="orbit-button orbit-button--primary orbit-button--block" href={localizedPath(locale, '/auth/sign-in')}>{t('auth.backToSignIn')}</Link>
            </div>
          ) : <p className="auth-lead" role="status">{t('auth.googleFinishing')}</p>}
        </div>
      </main>
    </div>
  )
}
