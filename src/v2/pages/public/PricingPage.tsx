import { ArrowRight, Check } from 'lucide-react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useAuth } from '../../../platform/auth/auth-context'
import { PublicFooter, PublicHeader } from '../../components/PublicChrome'
import { formatNumber } from '../../lib/format'
import { localizedPath } from '../../router/route-utils'
import { MonthDial } from '../../ui/MonthDial'
import { Reveal } from '../../ui/Reveal'
import { StatusPill } from '../../ui/primitives'
import './pricing.css'

const copy = {
  fa: {
    kicker: 'هزینه',
    title: 'فعلا همه‌چیز رایگان است.',
    lead: 'برنامه را با هوش مصنوعی خودت می‌سازی و Momentum آن را هر روز جلوی چشمت می‌گذارد. پرداختی در کار نیست و کارتی نمی‌خواهیم.',
    offers: 'راه‌های داشتن برنامه',
    days: 'روز',
    own: {
      badge: 'رایگان',
      title: 'با هوش مصنوعی خودت',
      body: 'Momentum هدف روزانه و غذاها و حرکت‌های مناسبت را حساب می‌کند و یک پرامپت آماده می‌دهد. آن را به ChatGPT، Claude، Gemini یا هر ابزار دیگری بده و فایلش را برگردان.',
      features: [
        'برنامه‌ی سی‌روزه‌ی غذا و تمرین، بررسی‌شده پیش از ورود به حسابت.',
        'چند گزینه برای هر وعده و جایگزینی هر وقت خواستی.',
        'فهرست خرید، ویدیوی حرکت‌ها و ثبت تمرین.',
        'روند پیشرفت؛ ماه بعد از نتیجه‌ی همین ماه ساخته می‌شود.',
      ],
      start: 'شروع رایگان',
      build: 'ساخت برنامه',
    },
    soon: {
      badge: 'به زودی',
      title: 'Momentum برایت می‌سازد',
      body: 'بدون کپی و فایل، با یک دکمه. هنوز آماده نیست و زمان و هزینه‌اش را وقتی قطعی شد همین‌جا می‌نویسیم.',
      alt: 'بشقاب مرغ زعفرانی با برنج و سالاد',
    },
  },
  en: {
    kicker: 'Cost',
    title: 'Everything is free for now.',
    lead: 'You build the plan with your own AI, and Momentum puts it in front of you every day. There is nothing to pay and no card to add.',
    offers: 'Ways to get a plan',
    days: 'days',
    own: {
      badge: 'Free',
      title: 'With your own AI',
      body: 'Momentum works out your daily targets and the foods and exercises that fit you, then hands you a ready prompt. Give it to ChatGPT, Claude, Gemini or any other tool and bring the file back.',
      features: [
        'A thirty-day food and training plan, checked before it enters your account.',
        'Options for every meal, and swaps whenever you want.',
        'Shopping list, exercise videos and workout logging.',
        'Progress trends, and a next month built on how this one went.',
      ],
      start: 'Start free',
      build: 'Build my plan',
    },
    soon: {
      badge: 'Coming soon',
      title: 'Momentum builds it for you',
      body: 'No copying and no files, just one button. It is not ready yet. Timing and cost will be posted here once they are settled.',
      alt: 'Saffron chicken with rice and salad',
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
        <section className="pricing-hero">
          <div className="pricing-hero__copy">
            <p className="pricing-kicker">{text.kicker}</p>
            <h1>{text.title}</h1>
          </div>
          <div className="pricing-hero__aside"><p className="pricing-lead">{text.lead}</p></div>
        </section>
        <section aria-label={text.offers} className="pricing-offers">
          <Reveal as="article" className="pricing-offer pricing-offer--membership">
            <MonthDial className="pricing-offer__dial" day={30} trainingDays={[2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30]}>
              <span className="pricing-offer__dial-num">{formatNumber(30, locale)}</span>
              <span className="pricing-offer__dial-unit">{text.days}</span>
            </MonthDial>
            <div className="pricing-offer__copy">
              <StatusPill tone="success">{text.own.badge}</StatusPill>
              <h2>{text.own.title}</h2>
              <p className="pricing-offer__body">{text.own.body}</p>
              <ul>{text.own.features.map((feature) => <li key={feature}><Check aria-hidden="true" size={16} />{feature}</li>)}</ul>
              <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, authenticated ? '/app/build-plan' : '/auth/sign-up')}>
                {authenticated ? text.own.build : text.own.start}<ArrowRight aria-hidden="true" className="directional-icon" size={18} />
              </Link>
            </div>
          </Reveal>
          <Reveal as="article" className="pricing-offer pricing-offer--gift" delay={90}>
            <figure className="pricing-offer__photo"><img alt={text.soon.alt} decoding="async" loading="lazy" src="/landing/meal.webp" /></figure>
            <div className="pricing-offer__copy">
              <StatusPill tone="energy">{text.soon.badge}</StatusPill>
              <h2>{text.soon.title}</h2>
              <p className="pricing-offer__body">{text.soon.body}</p>
            </div>
          </Reveal>
        </section>
      </main>
      <PublicFooter locale={locale} />
    </div>
  )
}
