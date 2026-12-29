import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useAuth } from '../../../platform/auth/auth-context'
import { PublicFooter, PublicHeader } from '../../components/PublicChrome'
import { localizedPath } from '../../router/route-utils'
import { MonthLine } from '../../ui/Strokes'
import { StatusPill } from '../../ui/primitives'
import './pricing.css'

const copy = {
  fa: {
    title: 'فعلا همه‌چیز رایگان است',
    lead: 'برنامه را با هوش مصنوعی خودت می‌سازی و Momentum آن را هر روز جلوی چشمت می‌گذارد. پرداختی در کار نیست و کارتی نمی‌خواهیم.',
    offers: 'راه‌های داشتن برنامه',
    own: {
      badge: 'رایگان',
      title: 'با هوش مصنوعی خودت',
      body: 'Momentum هدف روزانه و غذاها و حرکت‌های مناسبت را حساب می‌کند و یک پرامپت آماده می‌دهد. آن را به ChatGPT، Claude، Gemini یا هر ابزار دیگری بده و فایلش را برگردان.',
      features: [
        'برنامه‌ی سی‌روزه‌ی غذا و تمرین، بررسی‌شده پیش از ورود به حسابت',
        'چند گزینه برای هر وعده و جایگزینی هر وقت خواستی',
        'فهرست خرید، ویدیوی حرکت‌ها و ثبت تمرین',
        'روند پیشرفت؛ ماه بعد از نتیجه‌ی همین ماه ساخته می‌شود',
      ],
      start: 'شروع رایگان',
      build: 'ساخت برنامه',
    },
    soon: {
      badge: 'به زودی',
      title: 'Momentum برایت می‌سازد',
      body: 'بدون کپی و فایل، با یک دکمه. هنوز آماده نیست و زمان و هزینه‌اش را وقتی قطعی شد همین‌جا می‌نویسیم.',
    },
  },
  en: {
    title: 'Everything is free for now',
    lead: 'You build the plan with your own AI, and Momentum puts it in front of you every day. There is nothing to pay and no card to add.',
    offers: 'Ways to get a plan',
    own: {
      badge: 'Free',
      title: 'With your own AI',
      body: 'Momentum works out your daily targets and the foods and exercises that fit you, then hands you a ready prompt. Give it to ChatGPT, Claude, Gemini or any other tool and bring the file back.',
      features: [
        'A thirty-day food and training plan, checked before it enters your account',
        'Options for every meal, and swaps whenever you want',
        'Shopping list, exercise videos and workout logging',
        'Progress trends, and a next month built on how this one went',
      ],
      start: 'Start free',
      build: 'Build my plan',
    },
    soon: {
      badge: 'Coming soon',
      title: 'Momentum builds it for you',
      body: 'No copying and no files, just one button. It is not ready yet. Timing and cost will be posted here once they are settled.',
    },
  },
} as const

/** Everything is free for now: the user's own AI builds the plan; Momentum's own builder comes later. */
export function PricingPage({ locale }: { locale: AppLocale }) {
  const { status } = useAuth()
  const text = copy[locale]
  const authenticated = status === 'authenticated'
  return (
    <div className="public-page pricing-page screen-enter">
      <PublicHeader locale={locale} />
      <main>
        <header className="pricing-hero">
          <h1>{text.title}</h1>
          <p>{text.lead}</p>
        </header>
        <MonthLine day={30} label={text.offers} trainingDays={[2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30]} />
        <section aria-label={text.offers} className="pricing-offers">
          <article className="pricing-offer">
            <StatusPill tone="success">{text.own.badge}</StatusPill>
            <h2>{text.own.title}</h2>
            <p>{text.own.body}</p>
            <ul>{text.own.features.map((feature) => <li key={feature}>{feature}</li>)}</ul>
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, authenticated ? '/app/build-plan' : '/auth/sign-up')}>
              {authenticated ? text.own.build : text.own.start}
            </Link>
          </article>
          <article className="pricing-offer pricing-offer--soon">
            <StatusPill tone="neutral">{text.soon.badge}</StatusPill>
            <h2>{text.soon.title}</h2>
            <p>{text.soon.body}</p>
          </article>
        </section>
      </main>
      <PublicFooter locale={locale} />
    </div>
  )
}
