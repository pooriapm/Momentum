import { useTranslation } from 'react-i18next'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { localizedPath } from '../../router/route-utils'
import { PAYMENTS_LIVE, paywallInventoryId, type EntitlementSnapshot } from '../../entitlement'
import { Notice } from '../../ui/feedback'
import '../../entitlement/entitlement.css'

export function EntitlementGate({ locale, snapshot }: { locale: AppLocale; snapshot: EntitlementSnapshot }) {
  const { t } = useTranslation()
  const fa = locale === 'fa'
  const id = paywallInventoryId(snapshot)
  const copy = gateCopy(id, fa)
  const membershipHref = localizedPath(locale, '/app/me')
  const pricingHref = localizedPath(locale, '/pricing')
  const onboardingHref = localizedPath(locale, '/onboarding')
  const primaryHref = snapshot.onboardingStatus !== 'complete' ? onboardingHref : membershipHref
  const primaryLabel = snapshot.onboardingStatus !== 'complete'
    ? t('entitlement.continueSetup')
    : id === 'LIFE-10' ? t('entitlement.recover') : t('entitlement.startMembership')

  return (
    <main className="entitlement-gate screen-enter" data-inventory={id}>
      <div className="entitlement-gate__body">
        <h1>{copy.title}</h1>
        <p>{copy.body}</p>
        <p>{t('entitlement.oneSku')} {t('entitlement.notTrial')}</p>
        <p>{t('entitlement.generationBlocked')}</p>
        {!PAYMENTS_LIVE ? <Notice role="note">{t('entitlement.paymentsNotLive')}</Notice> : null}
        <div className="entitlement-gate__actions">
          <Link className="orbit-button orbit-button--primary" href={primaryHref}>{primaryLabel}</Link>
          <Link className="orbit-button orbit-button--secondary" href={pricingHref}>{t('entitlement.viewPricing')}</Link>
        </div>
      </div>
    </main>
  )
}

function gateCopy(id: ReturnType<typeof paywallInventoryId>, fa: boolean) {
  if (id === 'LIFE-07') {
    return {
      title: fa ? 'ساخت خودکار برنامه متوقف شد' : 'Automatic planning is paused',
      body: fa
        ? 'پاسخ سلامتی نیاز به بررسی خارج از این سرویس دارد. هیچ درخواست ماهانه‌ای مصرف نشده است.'
        : 'A health answer requires review outside this service. No monthly generation request has been consumed.',
    }
  }
  if (id === 'LIFE-05') {
    return {
      title: fa ? 'بودجه هدیه فعلاً تمام شده' : 'The gift budget is currently exhausted',
      body: fa
        ? 'هدیه برنامه اول تضمینی یا دایمی نیست. برای ساخت برنامه، عضویت واحد لازم است. رزروهای قبلی باطل نمی‌شوند.'
        : 'The first-plan gift is not permanent or guaranteed. The single membership is required to create a plan. Earlier reservations are not revoked.',
    }
  }
  if (id === 'LIFE-10') {
    return {
      title: fa ? 'پرداخت را بازیابی کن' : 'Recover payment to continue',
      body: fa
        ? 'تا تعیین وضعیت عضویت، ساخت دوره بعد شروع نمی‌شود و برنامه‌های قبلی قابل مشاهده می‌مانند.'
        : 'The next plan cannot start until membership resolves; past plans remain readable.',
    }
  }
  if (id === 'LIFE-11') {
    return {
      title: fa ? 'عضویت برای چرخه بعد لازم است' : 'Membership is required for the next cycle',
      body: fa
        ? 'برنامه‌های قبلی خواندنی می‌مانند. چرخه بعد ساخته نمی‌شود.'
        : 'Previous plans stay readable. The next cycle is blocked.',
    }
  }
  if (id === 'LIFE-17') {
    return {
      title: fa ? 'پیش از دوره پولی یک مورد را اصلاح کن' : 'Fix one item before the paid cycle',
      body: fa
        ? 'روش پرداخت چرخه پولی ثبت نشده است. ایمیل، روش پرداخت و کشور صورتحساب فیلدهای جدا هستند.'
        : 'The paid-cycle payment method is missing. Email, payment method, and billing country are distinct named fields.',
    }
  }
  return {
    title: fa ? 'برنامه اول هدیه است' : 'Your first plan is a gift',
    body: fa
      ? 'برای شروع برنامه اول کارت لازم نیست. ادامه از چرخه دوم به عضویت Momentum نیاز دارد.'
      : 'No card is required to start the first plan. Momentum membership is required from cycle two.',
  }
}
