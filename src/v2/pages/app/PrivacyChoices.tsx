import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { loadAccountSettings, setAnalyticsConsent, withdrawHealthConsent } from '../../settings/repository'
import { Notice } from '../../ui/feedback'
import { Switch } from '../../ui/FormControls'
import { Button } from '../../ui/primitives'

/** What the person has allowed, and how to take it back. */
export function PrivacyChoices({ locale, preview }: { locale: AppLocale; preview: boolean }) {
  const fa = locale === 'fa'
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const query = useQuery({ queryKey: ['account-settings'], queryFn: loadAccountSettings, enabled: !preview })
  const [analytics, setAnalytics] = useState<boolean | null>(null)
  const [withdrawn, setWithdrawn] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<'analytics' | 'health' | null>(null)
  const [error, setError] = useState(false)
  if (!preview && !query.data) return null

  const profile = query.data?.profile
  const healthAllowed = !withdrawn && (preview || Boolean(profile?.health_data_consent_at))
  const locked = busy !== null || (!preview && !online)

  async function run(kind: 'analytics' | 'health', action: () => Promise<unknown>, done: () => void) {
    setBusy(kind)
    setError(false)
    try {
      if (!preview) await action()
      done()
      if (!preview) {
        await Promise.all([
          queryClient.invalidateQueries({ queryKey: ['account-settings'] }),
          queryClient.invalidateQueries({ queryKey: ['active-plan'] }),
        ])
      }
    } catch {
      setError(true)
    } finally {
      setBusy(null)
    }
  }

  return (
    <>
      <section>
        <Switch
          checked={analytics ?? Boolean(profile?.analytics_consent_at)}
          description={fa ? 'فقط این‌که کدام بخش‌ها باز شده؛ نه نام، ایمیل، متن یا اطلاعات سلامتت' : 'Only which parts are opened; never your name, email, text or health details'}
          disabled={locked}
          label={fa ? 'فرستادن آمار استفاده' : 'Share usage statistics'}
          onChange={(event) => {
            const enabled = event.target.checked
            void run('analytics', () => setAnalyticsConsent(enabled), () => setAnalytics(enabled))
          }}
        />
      </section>
      <section>
        <div>
          <h2>{fa ? 'استفاده از پاسخ‌های سلامت' : 'Use of your health answers'}</h2>
          <p>{healthAllowed
            ? confirming
              ? (fa ? 'دیگر برنامه‌ی تازه‌ای برایت ساخته نمی‌شود و خودت نمی‌توانی این را برگردانی. داده‌های قبلی می‌ماند تا حذفشان کنی.' : 'No new plan will be built for you, and you cannot turn this back on yourself. Existing data stays until you delete it.')
              : (fa ? 'اجازه داده‌ای برای ساخت برنامه‌ات استفاده شود' : 'You allowed them to be used to build your plan')
            : (fa ? 'اجازه را پس گرفته‌ای و برنامه‌ی تازه ساخته نمی‌شود' : 'You withdrew permission, so no new plan is built')}</p>
        </div>
        {healthAllowed ? (
          confirming ? (
            <div className="account-data-grid__actions">
              <Button onClick={() => setConfirming(false)} variant="ghost">{fa ? 'انصراف' : 'Cancel'}</Button>
              <Button disabled={locked} loading={busy === 'health'} onClick={() => void run('health', withdrawHealthConsent, () => { setWithdrawn(true); setConfirming(false) })} variant="danger">{fa ? 'اجازه را پس می‌گیرم' : 'Withdraw'}</Button>
            </div>
          ) : <Button disabled={locked} onClick={() => setConfirming(true)} variant="secondary">{fa ? 'پس گرفتن اجازه' : 'Withdraw permission'}</Button>
        ) : null}
      </section>
      {error ? <Notice tone="error">{fa ? 'ذخیره نشد. دوباره امتحان کن.' : 'That was not saved. Try again.'}</Notice> : null}
    </>
  )
}
