import { ArrowRight, ShieldAlert } from 'lucide-react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import type { AccountDashboardView } from '../../data/repository'
import { localizedPath } from '../../router/route-utils'
import { MonthLine } from '../../ui/Strokes'
import './build-plan.css'

/** What a signed-in person without a plan sees: finish setup, a safety stop, or the ways to a plan. */
export function PrePlanState({ account, locale }: { account: AccountDashboardView; locale: AppLocale }) {
  const fa = locale === 'fa'
  const blocked = account.onboardingStatus === 'automation_blocked' || account.aiPlanAccess.state === 'safety_blocked'

  if (blocked || account.onboardingStatus !== 'complete') {
    return (
      <main className="pre-plan-state screen-enter">
        {blocked ? <span className="pre-plan-state__icon"><ShieldAlert size={18} /></span> : <MonthLine day={1} label="" />}
        <h1>{blocked ? (fa ? 'مسیر امن‌تر برای تو' : 'A safer path for you') : (fa ? 'اول شناختت را کامل کنیم' : 'Let’s finish your setup')}</h1>
          <p>{blocked
            ? (fa ? 'برنامه‌ریزی خودکار برای شرایط ثبت‌شده مناسب نیست. Momentum می‌تواند فقط اطلاعات عمومی نشان دهد.' : 'Automated planning is not appropriate for the recorded health context. Momentum can only provide general information.')
            : (fa ? 'اطلاعات لازم هنوز کامل نشده است.' : 'Required profile information is not complete yet.')}</p>
        {blocked ? null : <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/onboarding')}>{fa ? 'ادامه‌ی راه‌اندازی' : 'Continue setup'}</Link>}
        <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>{fa ? 'دیدن نمونه' : 'View preview'}</Link>
      </main>
    )
  }

  return (
    <main className="app-page plan-paths screen-enter">
      <header>
        <h1>{fa ? 'برنامه‌ی این ماه را بساز' : 'Build this month’s plan'}</h1>
        <p>{fa ? 'پاسخ‌هایت ذخیره شد و هدف روزانه‌ات حساب شده است. همه‌چیز رایگان است.' : 'Your answers are saved and your daily targets are worked out. Everything is free.'}</p>
      </header>
      <MonthLine className="plan-paths__month" day={1} label={fa ? 'سی روز خالی، آماده‌ی چیدن' : 'Thirty empty days, ready to fill'} />
      <section className="plan-path">
        <h2>{fa ? 'با هوش مصنوعی خودت' : 'With your own AI'}</h2>
        <ol>
          <li>{fa ? 'پرامپت مخصوص خودت را از Momentum بردار.' : 'Take the prompt Momentum made for you.'}</li>
          <li>{fa ? 'آن را به ChatGPT، Claude، Gemini یا هر هوش مصنوعی دیگری بده.' : 'Give it to ChatGPT, Claude, Gemini or any other AI.'}</li>
          <li>{fa ? 'فایل جواب را برگردان تا کل ماه در حسابت ساخته شود.' : 'Bring the file back and the whole month is built in your account.'}</li>
        </ol>
        <div className="build-plan-actions">
          <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/app/build-plan')}>{fa ? 'شروع' : 'Start'}<ArrowRight aria-hidden="true" className="directional-icon" size={18} /></Link>
          <Link className="orbit-button orbit-button--ghost" href={localizedPath(locale, '/onboarding/review')}>{fa ? 'بازبینی پاسخ‌ها' : 'Review your answers'}</Link>
        </div>
      </section>
      <section className="plan-path plan-path--soon">
        <h2>{fa ? 'Momentum برایت می‌سازد' : 'Momentum builds it for you'} <small>{fa ? 'به زودی' : 'Coming soon'}</small></h2>
        <p>{fa ? 'بدون کپی و فایل؛ برنامه با یک دکمه ساخته می‌شود. هنوز آماده نیست.' : 'No copying and no files, just one button. It is not ready yet.'}</p>
      </section>
    </main>
  )
}
