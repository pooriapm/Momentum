import { Glass } from 'glisse'
import { ArrowRight, Eye, EyeOff } from 'lucide-react'
import { type FormEvent, useEffect, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import { FALLBACK_LEGAL_DOCUMENT_VERSIONS, loadLegalDocumentVersions } from '../../../config/legal'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useAuth } from '../../../platform/auth/auth-context'
import { classifyAuthError } from '../../../platform/auth/auth-errors'
import { googleSignInUrl } from '../../../platform/auth/google-sign-in'
import { runtimeConfig } from '../../../platform/config/runtime'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { PublicHeader } from '../../components/PublicChrome'
import { localizedPath } from '../../router/route-utils'
import { Checkbox, Input } from '../../ui/FormControls'
import { Button } from '../../ui/primitives'
import { MonthLine } from '../../ui/Strokes'
import { SceneVideo } from '../../components/SceneVideo'
import { Notice } from '../../ui/feedback'
import './auth.css'

const PENDING_EMAIL_KEY = 'momentum.pendingVerificationEmail'
const RESEND_COOLDOWN_SECONDS = 60

function readPendingEmail() {
  try {
    return sessionStorage.getItem(PENDING_EMAIL_KEY) ?? ''
  } catch {
    return ''
  }
}

function writePendingEmail(email: string) {
  try {
    sessionStorage.setItem(PENDING_EMAIL_KEY, email)
  } catch {
    // sessionStorage can be blocked; verification still works from the email link.
  }
}

/** Supabase sends a dead email link back with the reason in the address. */
function readLinkFailure() {
  const hash = new URLSearchParams(window.location.hash.replace(/^#/, ''))
  const query = new URLSearchParams(window.location.search)
  return ['error', 'error_code'].some((key) => hash.has(key) || query.has(key))
}

/** Google's own mark, in its own colours. */
function GoogleMark() {
  return (
    <svg aria-hidden="true" height="18" viewBox="0 0 48 48" width="18">
      <path d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" fill="#EA4335" />
      <path d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" fill="#4285F4" />
      <path d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" fill="#FBBC05" />
      <path d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" fill="#34A853" />
    </svg>
  )
}

export function AuthPage({ locale, mode }: { locale: AppLocale; mode: 'sign-in' | 'sign-up' | 'recover' | 'update-password' | 'verify' }) {
  const { t } = useTranslation()
  const [, navigate] = useLocation()
  const { signIn, signUp, resendConfirmation, requestPasswordReset, updatePassword, isConfigured, user } = useAuth()
  const online = useOnlineStatus()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [passwordConfirm, setPasswordConfirm] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const formRef = useRef<HTMLFormElement>(null)
  const [acceptedTerms, setAcceptedTerms] = useState(false)
  const [acceptedPrivacy, setAcceptedPrivacy] = useState(false)
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({})
  const [cooldown, setCooldown] = useState(0)
  const [needsResend, setNeedsResend] = useState(false)
  const [emailTaken, setEmailTaken] = useState(false)
  const [linkFailed, setLinkFailed] = useState(() => mode === 'verify' && readLinkFailure())
  const [legalVersions, setLegalVersions] = useState(FALLBACK_LEGAL_DOCUMENT_VERSIONS)
  const isSignUp = mode === 'sign-up'
  const isRecover = mode === 'recover'
  const isUpdatePassword = mode === 'update-password'
  const isVerify = mode === 'verify'
  const fa = locale === 'fa'
  const offersGoogle = (mode === 'sign-in' || isSignUp) && isConfigured && Boolean(runtimeConfig.googleClientId)
  const verified = Boolean(user?.email_confirmed_at)
  const pendingEmail = user?.email ?? readPendingEmail()
  const resendEmail = isVerify ? pendingEmail || email.trim() : email.trim() || pendingEmail

  useEffect(() => {
    if (cooldown <= 0) return
    const timer = window.setInterval(() => setCooldown((value) => Math.max(0, value - 1)), 1000)
    return () => window.clearInterval(timer)
  }, [cooldown])

  useEffect(() => {
    void loadLegalDocumentVersions().then(setLegalVersions)
  }, [])

  function failureMessage(kind: ReturnType<typeof classifyAuthError>) {
    if (kind === 'offline') return t('auth.offline')
    if (kind === 'rate_limited') return t('auth.rateLimited')
    if (kind === 'unverified') return t('auth.unverified')
    if (kind === 'email_taken') return t('auth.emailTaken')
    if (kind === 'invalid_link') return t('auth.invalidLink')
    if (kind === 'invalid_credentials') return t('auth.error')
    return t('auth.error')
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (loading || !isConfigured) return
    const normalizedEmail = email.trim()
    setError('')
    setMessage('')
    setNeedsResend(false)
    setEmailTaken(false)
    const nextFieldErrors: Record<string, string> = {}
    if (!online) {
      setError(t('auth.offline'))
      return
    }
    if (!isUpdatePassword && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      nextFieldErrors.email = t('auth.emailInvalid')
    }
    if (!isRecover && !isVerify && password.length < 8) {
      nextFieldErrors.password = t('auth.passwordHint')
    }
    if (isUpdatePassword && password !== passwordConfirm) {
      nextFieldErrors.passwordConfirm = t('auth.passwordMismatch')
    }
    if (isSignUp && !acceptedTerms) nextFieldErrors.terms = t('auth.termsRequired')
    if (isSignUp && !acceptedPrivacy) nextFieldErrors.privacy = t('auth.privacyRequired')
    setFieldErrors(nextFieldErrors)
    if (Object.keys(nextFieldErrors).length > 0) {
      setError(t('auth.fixFields'))
      window.requestAnimationFrame(() => formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus())
      return
    }

    setLoading(true)
    try {
      if (isRecover) {
        await requestPasswordReset(normalizedEmail, locale)
        setMessage(t('auth.recoverSent'))
      } else if (isUpdatePassword) {
        await updatePassword(password)
        setMessage(t('auth.passwordUpdated'))
      } else if (isSignUp) {
        const outcome = await signUp(normalizedEmail, password, locale)
        if (outcome === 'confirmation-required') {
          writePendingEmail(normalizedEmail)
          navigate(localizedPath(locale, '/auth/verify'))
        } else {
          navigate(localizedPath(locale, '/onboarding'))
        }
      } else {
        await signIn(normalizedEmail, password)
        navigate(localizedPath(locale, '/app/today'))
      }
    } catch (cause) {
      const kind = classifyAuthError(cause)
      setError(failureMessage(kind))
      setEmailTaken(kind === 'email_taken')
      if (kind === 'unverified') {
        writePendingEmail(normalizedEmail)
        setNeedsResend(true)
      }
    } finally {
      setLoading(false)
    }
  }

  async function handleGoogle() {
    if (googleLoading || loading) return
    setError('')
    setMessage('')
    setGoogleLoading(true)
    try {
      window.location.assign(await googleSignInUrl(locale))
    } catch (cause) {
      setError(classifyAuthError(cause) === 'offline' ? t('auth.offline') : t('auth.googleFailed'))
      setGoogleLoading(false)
    }
  }

  async function handleResend() {
    if (!resendEmail || cooldown > 0 || loading || !online || !isConfigured) return
    setError('')
    setMessage('')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(resendEmail)) {
      setFieldErrors({ email: t('auth.emailInvalid') })
      return
    }
    setFieldErrors({})
    setLoading(true)
    try {
      await resendConfirmation(resendEmail, locale)
      // Email links open in a new tab, so this tab may only now learn the address.
      writePendingEmail(resendEmail)
      if (linkFailed) {
        setLinkFailed(false)
        window.history.replaceState(window.history.state, '', window.location.pathname)
      }
      setCooldown(RESEND_COOLDOWN_SECONDS)
      setMessage(t('auth.resendSent'))
    } catch (cause) {
      setError(failureMessage(classifyAuthError(cause)))
    } finally {
      setLoading(false)
    }
  }

  const deadLink = linkFailed && !verified
  const continueLink = (
    <Link className={`orbit-button orbit-button--${deadLink ? 'secondary' : 'primary'} orbit-button--block`} href={localizedPath(locale, verified ? '/onboarding' : '/auth/sign-in')}>
      {verified ? t('auth.continueOnboarding') : t('common.signIn')}
    </Link>
  )
  const lead = isVerify
    ? deadLink ? (fa ? 'یک لینک تازه می‌فرستیم.' : 'We’ll send you a new link.') : (fa ? 'لینک را در ایمیل باز کن.' : 'Open the link in your email.')
    : isRecover
      ? (fa ? 'لینک بازیابی را می‌فرستیم.' : 'We’ll email you a reset link.')
      : isUpdatePassword
        ? (fa ? 'یک رمز تازه انتخاب کن.' : 'Choose a new password.')
        : isSignUp
          ? (fa ? 'یک حساب برای Momentum. برنامه این ماه همین‌جا می‌ماند.' : 'An account for Momentum. This month’s plan stays here.')
          : (fa ? 'برگرد سر برنامه.' : 'Pick up your plan.')

  return (
    <div className="public-page auth-page">
      <PublicHeader locale={locale} />
      <main className="auth-layout">
        <aside aria-hidden="true" className="stage auth-aside">
          <div className="stage__scene"><SceneVideo id={isSignUp ? 'goblet-squat' : 'brisk-walk'} /></div>
          <Glass className="stage__glass auth-aside__glass">
            <MonthLine day={isSignUp ? 1 : 12} label="" trainingDays={[2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30]} />
            <p>{isSignUp
              ? (fa ? 'روز اول ماه از همین‌جا شروع می‌شود' : 'Day one of the month starts here')
              : (fa ? 'ماه سر جایش است؛ از همان روزی که ماندی ادامه بده' : 'The month is where you left it. Carry on from today')}</p>
          </Glass>
        </aside>
        <div className="auth-sheet" key={mode}>
          <h1>{isVerify ? (fa ? 'تایید ایمیل' : 'Verify your email') : isRecover ? (fa ? 'بازیابی حساب' : 'Recover your account') : isUpdatePassword ? (fa ? 'رمز تازه بساز' : 'Create a new password') : isSignUp ? t('auth.titleUp') : t('auth.titleIn')}</h1>
          <p className="auth-lead">{lead}</p>
          {!isConfigured ? <Notice live={false} tone="warning">{t('auth.cloudMissing')}</Notice> : null}
          {!online ? <Notice tone="warning">{t('auth.offline')}</Notice> : null}
          {offersGoogle ? (
            <div className="auth-google">
              <Button block icon={<GoogleMark />} loading={googleLoading} onClick={() => void handleGoogle()} type="button" variant="secondary">{t('auth.google')}</Button>
              <p className="auth-google__legal">
                {t('auth.googleLegalBefore')} <Link href={localizedPath(locale, '/terms')} target="_blank">{t('auth.googleTerms')}</Link> {t('auth.googleLegalAnd')} <Link href={localizedPath(locale, '/privacy')} target="_blank">{t('auth.googlePrivacy')}</Link>{fa ? ' ' : ''}{t('auth.googleLegalAfter')}
              </p>
              <p className="auth-google__or"><span>{t('auth.orEmail')}</span></p>
            </div>
          ) : null}
          {isVerify ? (
            <div className="auth-verification-state">
              {deadLink ? <Notice tone="error">{t('auth.staleLink')}</Notice> : <p>{verified ? t('auth.verifyComplete') : t('auth.verifyWaiting')}</p>}
              {pendingEmail ? <p><bdi>{pendingEmail}</bdi></p> : !verified ? (
                <Input
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  dir="ltr"
                  disabled={!isConfigured}
                  error={fieldErrors.email}
                  label={t('auth.email')}
                  onChange={(event) => setEmail(event.target.value)}
                  type="email"
                  value={email}
                />
              ) : null}
              {error ? <Notice tone="error">{error}</Notice> : null}
              {message ? <Notice tone="success">{message}</Notice> : null}
              {!deadLink ? continueLink : null}
              {!verified ? (
                <Button
                  block
                  disabled={!isConfigured || !online || !resendEmail || cooldown > 0}
                  loading={loading}
                  onClick={() => void handleResend()}
                  type="button"
                  variant={deadLink ? 'primary' : 'secondary'}
                >
                  {cooldown > 0 ? t('auth.resendWait', { seconds: cooldown }) : t('auth.resend')}
                </Button>
              ) : null}
              {deadLink ? continueLink : null}
            </div>
          ) : isUpdatePassword && isConfigured && !user ? (
            <div className="auth-verification-state">
              <p>{t('auth.invalidLink')}</p>
              <Link className="orbit-button orbit-button--primary orbit-button--block" href={localizedPath(locale, '/auth/recover')}>{t('auth.requestNewLink')}</Link>
            </div>
          ) : (
            <form noValidate onSubmit={handleSubmit} ref={formRef}>
              {!isUpdatePassword ? (
                <Input
                  autoComplete="email"
                  autoCapitalize="none"
                  spellCheck={false}
                  dir="ltr"
                  disabled={!isConfigured}
                  error={fieldErrors.email}
                  label={t('auth.email')}
                  onChange={(event) => setEmail(event.target.value)}
                  required
                  type="email"
                  value={email}
                />
              ) : null}
              {!isRecover ? (
                <div className="auth-password-field">
                <Input
                  autoComplete={isSignUp || isUpdatePassword ? 'new-password' : 'current-password'}
                  disabled={!isConfigured}
                  error={fieldErrors.password}
                  hint={t('auth.passwordHint')}
                  label={t('auth.password')}
                  minLength={8}
                  onChange={(event) => setPassword(event.target.value)}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={password}
                />
                <button className="auth-password-toggle" type="button" aria-label={showPassword ? (fa ? 'پنهان کردن رمز عبور' : 'Hide password') : (fa ? 'نمایش رمز عبور' : 'Show password')} aria-pressed={showPassword} onClick={() => setShowPassword((value) => !value)}>
                  {showPassword ? <EyeOff aria-hidden="true" size={19} /> : <Eye aria-hidden="true" size={19} />}
                </button>
                </div>
              ) : null}
              {isUpdatePassword ? (
                <Input
                  autoComplete="new-password"
                  disabled={!isConfigured}
                  error={fieldErrors.passwordConfirm}
                  label={t('auth.passwordConfirm')}
                  minLength={8}
                  onChange={(event) => setPasswordConfirm(event.target.value)}
                  required
                  type={showPassword ? 'text' : 'password'}
                  value={passwordConfirm}
                />
              ) : null}
              {isSignUp ? (
                <div className="auth-legal-stack">
                  <Checkbox
                    appearance="plain"
                    checked={acceptedTerms}
                    error={fieldErrors.terms}
                    id="auth-terms"
                    label={t('onboarding.termsConsent')}
                    onChange={(event) => setAcceptedTerms(event.target.checked)}
                    required
                  >
                    <Link href={localizedPath(locale, '/terms')} onClick={(event) => event.stopPropagation()} target="_blank">{t('auth.readDocument')}</Link>
                    <bdi className="orbit-check__meta" dir="ltr">{legalVersions.terms}</bdi>
                  </Checkbox>
                  <Checkbox
                    appearance="plain"
                    checked={acceptedPrivacy}
                    error={fieldErrors.privacy}
                    id="auth-privacy"
                    label={t('onboarding.privacyConsent')}
                    onChange={(event) => setAcceptedPrivacy(event.target.checked)}
                    required
                  >
                    <Link href={localizedPath(locale, '/privacy')} onClick={(event) => event.stopPropagation()} target="_blank">{t('auth.readDocument')}</Link>
                    <bdi className="orbit-check__meta" dir="ltr">{legalVersions.privacy}</bdi>
                  </Checkbox>
                </div>
              ) : null}
              {error ? <Notice tone="error">{error}</Notice> : null}
              {message ? <Notice tone="success">{message}</Notice> : null}
              {emailTaken ? (
                <>
                  <Link className="orbit-button orbit-button--secondary orbit-button--block" href={localizedPath(locale, '/auth/sign-in')}>{t('common.signIn')}</Link>
                  <Link className="orbit-button orbit-button--secondary orbit-button--block" href={localizedPath(locale, '/auth/recover')}>{t('auth.recoverPassword')}</Link>
                </>
              ) : null}
              {needsResend ? (
                <Button
                  block
                  disabled={!isConfigured || !online || !resendEmail || cooldown > 0 || loading}
                  loading={loading}
                  onClick={() => void handleResend()}
                  type="button"
                  variant="secondary"
                >
                  {cooldown > 0 ? t('auth.resendWait', { seconds: cooldown }) : t('auth.resend')}
                </Button>
              ) : null}
              {isSignUp && loading ? <Notice tone="info">{t('auth.sendingEmail')}</Notice> : null}
              <Button block disabled={!isConfigured} loading={loading} type="submit">
                {isRecover ? (fa ? 'ارسال لینک' : 'Send link') : isUpdatePassword ? (fa ? 'ذخیره رمز تازه' : 'Save new password') : isSignUp ? t('auth.submitUp') : t('auth.submitIn')}
              </Button>
            </form>
          )}
          {!isVerify ? <Link className="auth-switch" href={localizedPath(locale, mode === 'sign-in' ? '/auth/sign-up' : '/auth/sign-in')}>
            {mode === 'sign-in' ? t('auth.switchToUp') : t('auth.switchToIn')}
          </Link> : null}
          {mode === 'sign-in' ? <Link className="auth-switch" href={localizedPath(locale, '/auth/recover')}>{fa ? 'رمز عبور را فراموش کرده‌ام' : 'Forgot password?'}</Link> : null}
          {!isConfigured ? (
            <Link className="orbit-button orbit-button--secondary orbit-button--block" href={localizedPath(locale, '/app/today?preview=1')}>
              {t('common.preview')} <ArrowRight className="directional-icon" size={17} />
            </Link>
          ) : null}
        </div>
      </main>
    </div>
  )
}
