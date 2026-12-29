import {
  ArrowRight,
  ArrowUp,
  CalendarDays,
  ChartLine,
  Check,
  ChevronDown,
  Dumbbell,
  Repeat,
  ShieldCheck,
  ShoppingBasket,
  Sun,
  UtensilsCrossed,
  type LucideIcon,
} from 'lucide-react'
import { useEffect, useState } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { formatNumber } from '../../lib/format'
import { localizedPath } from '../../router/route-utils'
import { PublicFooter, PublicHeader } from '../../components/PublicChrome'
import { GlassChrome } from '../../ui/primitives'
import { MonthDial } from '../../ui/MonthDial'
import { OrbitMark } from '../../ui/OrbitMark'
import { Reveal } from '../../ui/Reveal'
import './landing.css'

const copy = {
  fa: {
    badge: 'غذا و تمرین · برنامه ۳۰ روزه',
    title: 'یک ماه غذا و تمرین،',
    accent: 'چیده‌شده برای خودت.',
    subtitle: 'هدف، غذاهای دلخواه و روزهای تمرینت را بگو. Momentum یک پرامپت آماده می‌دهد، هوش مصنوعی خودت برنامه را می‌چیند و همه‌ی وعده‌ها و تمرین‌های سی روز در حسابت می‌نشیند. رایگان.',
    start: 'برنامه‌ام را بساز',
    sample: 'دیدن نمونه',
    trust: ['فعلا کاملا رایگان', 'فارسی و انگلیسی', 'داده سلامت برای تبلیغ فروخته نمی‌شود'],
    legend: { food: 'روزهای گذشته', training: 'روز تمرین', today: 'امروز' },
    preview: {
      label: 'نمونه صفحه امروز در Momentum',
      day: 'روز ۱۲ از ۳۰',
      greeting: 'صبح بخیر، آوا',
      target: 'هدف امروز',
      kcal: 'کالری',
      protein: 'پروتئین',
      nextMeal: 'وعده بعدی · ناهار',
      meal: 'مرغ زعفرانی، برنج و سالاد شیرازی',
      mealMeta: '۶۲۰ کالری · ۴۸ گرم پروتئین',
      training: 'تمرین امروز',
      workout: 'قدرتی پایین‌تنه',
      workoutMeta: '۶ حرکت · ۴۸ دقیقه',
      startWorkout: 'شروع تمرین',
      streak: 'هفته ۳ · ۸۴٪ پایبندی',
    },
    dayEyebrow: 'یک روز از ماه',
    dayTitle: 'هر روز، از قبل چیده شده.',
    dayBody: 'صبح که برنامه را باز کنی، روز جلویت است: چه بخوری، کی تمرین کنی، و بعدش چه. لازم نیست هر روز از نو تصمیم بگیری.',
    dayLabel: 'نمونه یک روز در برنامه',
    ribbon: [
      { time: '۰۷:۳۰', kind: 'food', title: 'صبحانه', body: 'املت سبزیجات و نان سنگک' },
      { time: '۱۰:۳۰', kind: 'food', title: 'میان‌وعده', body: 'ماست یونانی و گردو' },
      { time: '۱۳:۰۰', kind: 'food', title: 'ناهار', body: 'مرغ زعفرانی و سالاد شیرازی' },
      { time: '۱۸:۰۰', kind: 'training', title: 'تمرین', body: 'قدرتی پایین‌تنه · ۴۸ دقیقه' },
      { time: '۲۰:۳۰', kind: 'food', title: 'شام', body: 'عدس‌پلو با ماست' },
    ],
    howEyebrow: 'چطور کار می‌کند',
    howTitle: 'سه قدم تا یک ماه منظم',
    steps: [
      {
        title: 'از زندگی‌ات بگو',
        body: 'هدف، غذاهای مورد علاقه، چیزهایی که نمی‌خوری و روزهایی که برای تمرین وقت داری.',
        image: '/landing/meal.webp',
        alt: 'بشقاب مرغ زعفرانی با برنج و سالاد شیرازی',
      },
      {
        title: 'برنامه سی‌روزه‌ات را بگیر',
        body: 'پرامپت آماده‌ی Momentum را به هوش مصنوعی خودت بده و فایلش را برگردان. وعده‌ها، تمرین‌ها و فهرست خرید کل ماه ساخته می‌شود.',
        image: '/landing/training.webp',
        alt: 'تمرین قدرتی با دمبل، در نور پنجره خانه',
      },
      {
        title: 'هر روز دنبالش کن',
        body: 'امروز را باز کن و وعده و تمرین بعدی را ببین. یک روز جا ماند؟ بقیه ماه سر جایش است.',
        image: '/landing/continue.webp',
        alt: 'ادامه راه در نور صبح',
      },
    ],
    featuresEyebrow: 'داخل برنامه',
    featuresTitle: 'هر چیزی که برای این ماه لازم داری',
    features: [
      ['امروز', 'وعده بعدی و تمرین همان روز، بدون اینکه هر روز از نو تصمیم بگیری.'],
      ['تقویم ماه', 'روزهای تمرین و استراحت، برنامه غذایی و تمرینی، همه در یک تقویم.'],
      ['ثبت تمرین', 'ست، وزنه، تکرار، شدت و استراحت را همان موقع تمرین ثبت کن.'],
      ['فهرست خرید', 'مواد لازم برای وعده‌های ماه، آماده برای خرید.'],
      ['روند پیشرفت', 'وزن، پایبندی، ریکاوری و گزارش هفتگی، هفته به هفته.'],
      ['ماه بعد', 'وقتی دوره تمام شد، برنامه بعدی از همین ماه ساخته می‌شود؛ نه از صفر.'],
    ],
    setLog: { set: 'ست', kg: 'کیلو', reps: 'تکرار' },
    shopping: ['برنج ایرانی', 'سینه مرغ', 'زعفران', 'خیار و گوجه'],
    faqEyebrow: 'پرسش‌های رایج',
    faqTitle: 'پیش از شروع بدان',
    faq: [
      ['هزینه‌اش چقدر است؟', 'فعلا هیچ. برنامه را با هوش مصنوعی خودت می‌سازی و همه‌ی امکانات Momentum رایگان است.'],
      ['از کدام هوش مصنوعی می‌توانم استفاده کنم؟', 'ChatGPT، Claude، Gemini، DeepSeek یا هر ابزار دیگری که متن بلند می‌گیرد. اگر فایلش ایرادی داشته باشد، Momentum پیام اصلاح را آماده می‌کند تا برایش بفرستی. ساخت مستقیم برنامه با خود Momentum به زودی می‌آید.'],
      ['دوره سی‌روزه از کی شروع می‌شود؟', 'از روزی که برنامه‌ات آماده شد، نه از اول ماه تقویمی. دوره دقیقاً سی روز ادامه دارد.'],
      ['اگر یک وعده یا تمرین را جا بیندازم چه می‌شود؟', 'چیزی خط نمی‌خورد. بقیه ماه سر جایش می‌ماند و آنچه واقعاً اتفاق افتاد در برنامه ماه بعد لحاظ می‌شود.'],
      ['می‌توانم زبان را عوض کنم؟', 'بله. Momentum فارسی و انگلیسی است و هر وقت بخواهی از بالای صفحه زبان را عوض می‌کنی. کشور تو دسترسی را محدود نمی‌کند.'],
      ['با اطلاعات سلامتم چه می‌شود؟', 'در حساب خودت می‌ماند و برای تبلیغ فروخته نمی‌شود. Momentum آن را برای هیچ هوش مصنوعی نمی‌فرستد. پرامپت سن، قد، وزن و انتخاب‌هایت را دارد، نه نام و ایمیلت را، و خودت تصمیم می‌گیری آن را به کدام ابزار بدهی.'],
    ],
    pricingLink: 'چه چیزی رایگان است؟',
    safety: 'Momentum پزشک یا متخصص تغذیه نیست و جای اورژانس را نمی‌گیرد. این برنامه برای سلامت عمومی بزرگسالان است.',
    safetyLink: 'مرز ایمنی',
    finalKicker: 'سی روز',
    finalTitle: 'این ماه را با یک برنامه شروع کن.',
    finalBody: 'چند سوال درباره‌ی خودت، یک پرامپت آماده، و برنامه‌ی غذا و تمرین سی‌روزه‌ات. رایگان.',
    top: 'بازگشت به بالا',
  },
  en: {
    badge: 'Food + training · 30-day plan',
    title: 'A month of meals and workouts,',
    accent: 'planned around you.',
    subtitle: 'Tell Momentum your goal, the food you like, and the days you can train. It gives you a ready prompt, your own AI arranges the plan, and thirty days of meals and workouts land in your account. Free.',
    start: 'Build my plan',
    sample: 'See a sample',
    trust: ['Completely free for now', 'Persian and English', 'Health data never sold for ads'],
    legend: { food: 'Days behind you', training: 'Training day', today: 'Today' },
    preview: {
      label: 'Sample of the Momentum Today screen',
      day: 'Day 12 of 30',
      greeting: 'Good morning, Ava',
      target: 'Today’s target',
      kcal: 'kcal',
      protein: 'protein',
      nextMeal: 'Next meal · Lunch',
      meal: 'Saffron chicken, rice & Shirazi salad',
      mealMeta: '620 kcal · 48 g protein',
      training: 'Today’s training',
      workout: 'Lower-body strength',
      workoutMeta: '6 exercises · 48 min',
      startWorkout: 'Start workout',
      streak: 'Week 3 · 84% consistency',
    },
    dayEyebrow: 'One day of the month',
    dayTitle: 'Every day, already laid out.',
    dayBody: 'Open the plan in the morning and the day is there: what to eat, when to train, what comes next. No deciding from scratch.',
    dayLabel: 'A sample day in the plan',
    ribbon: [
      { time: '07:30', kind: 'food', title: 'Breakfast', body: 'Herb omelette, sangak bread' },
      { time: '10:30', kind: 'food', title: 'Snack', body: 'Greek yoghurt and walnuts' },
      { time: '13:00', kind: 'food', title: 'Lunch', body: 'Saffron chicken, Shirazi salad' },
      { time: '18:00', kind: 'training', title: 'Training', body: 'Lower-body strength · 48 min' },
      { time: '20:30', kind: 'food', title: 'Dinner', body: 'Lentil rice with yoghurt' },
    ],
    howEyebrow: 'How it works',
    howTitle: 'Three steps to a steady month',
    steps: [
      {
        title: 'Tell us about your life',
        body: 'Your goal, the food you like, what you can’t eat, and the days you have time to train.',
        image: '/landing/meal.webp',
        alt: 'Saffron chicken with rice and Shirazi salad',
      },
      {
        title: 'Get your thirty-day plan',
        body: 'Give Momentum’s ready prompt to your own AI and bring its file back. Meals, workouts and the shopping list are built for the whole month.',
        image: '/landing/training.webp',
        alt: 'A strength session with a dumbbell, in window light at home',
      },
      {
        title: 'Follow it day by day',
        body: 'Open Today for the next meal and session. Missed a day? The rest of the month is still there.',
        image: '/landing/continue.webp',
        alt: 'Walking on into the morning light',
      },
    ],
    featuresEyebrow: 'Inside the plan',
    featuresTitle: 'Everything this month needs',
    features: [
      ['Today', 'The next meal and that day’s session, so you don’t redecide the day.'],
      ['Month calendar', 'Training and rest days, nutrition and workouts, on one calendar.'],
      ['Workout logging', 'Log sets, weight, reps, effort, and rest while you train.'],
      ['Shopping list', 'What the month’s meals need, ready to shop.'],
      ['Progress', 'Weight, consistency, recovery, and a weekly report, week by week.'],
      ['Next month', 'When the period ends, the next plan builds on this one, not a blank page.'],
    ],
    setLog: { set: 'Set', kg: 'kg', reps: 'Reps' },
    shopping: ['Basmati rice', 'Chicken breast', 'Saffron', 'Cucumber, tomato'],
    faqEyebrow: 'FAQ',
    faqTitle: 'Know before you start',
    faq: [
      ['What does it cost?', 'Nothing for now. You build the plan with your own AI, and every Momentum feature is free.'],
      ['Which AI can I use?', 'ChatGPT, Claude, Gemini, DeepSeek, or any other tool that accepts a long message. If its file has a problem, Momentum writes the fix message for you to send back. Plans built directly by Momentum are coming soon.'],
      ['When does the thirty-day period start?', 'On the day your plan is ready, not on the first of the calendar month. It lasts exactly thirty days.'],
      ['What if I miss a meal or a workout?', 'Nothing gets crossed out. The rest of the month stays in place, and what actually happened shapes next month’s plan.'],
      ['Can I switch language?', 'Yes. Momentum works in Persian and English, and you can switch at any time from the top of the page. Your country never blocks access.'],
      ['What happens to my health details?', 'They stay in your account and are never sold for ads. Momentum does not send them to any AI. The prompt has your age, height, weight and choices, but not your name or email, and you decide which tool gets it.'],
    ],
    pricingLink: 'See what is free',
    safety: 'Momentum is not a doctor or a dietitian, and it is not an emergency service. The plan is for adult general wellness.',
    safetyLink: 'Safety boundary',
    finalKicker: 'Thirty days',
    finalTitle: 'Start this month with a plan.',
    finalBody: 'A few questions about you, one ready prompt, and your thirty-day food and training plan. Free.',
    top: 'Back to top',
  },
} as const

/** Three sessions a week, the sample month the hero and the calendar tile share. */
const SAMPLE_TRAINING_DAYS = [2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30] as const
const SAMPLE_DAY = 12

const featureIcons: readonly LucideIcon[] = [Sun, CalendarDays, Dumbbell, ShoppingBasket, ChartLine, Repeat]

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

function TodayPreview({ locale }: { locale: AppLocale }) {
  const text = copy[locale].preview
  const number = (value: number) => formatNumber(value, locale)
  return (
    <div aria-label={text.label} className="land-device" role="img">
      <div aria-hidden="true" className="land-device__screen">
        <div className="land-device__top">
          <OrbitMark size={24} />
          <span className="land-device__day">{text.day}</span>
          <span className="land-device__avatar">{locale === 'fa' ? 'آ' : 'A'}</span>
        </div>
        <p className="land-device__greeting">{text.greeting}</p>
        <div className="land-device__card land-device__targets">
          <div>
            <small>{text.target}</small>
            <strong>{number(2180)} <span>{text.kcal}</span></strong>
          </div>
          <div>
            <small>{text.protein}</small>
            <strong>{number(148)}{locale === 'fa' ? ' گرم' : 'g'}</strong>
          </div>
          <div className="land-device__bar"><i /></div>
        </div>
        <div className="land-device__card">
          <small>{text.nextMeal}</small>
          <div className="land-device__row">
            <img alt="" decoding="async" src="/landing/meal.webp" />
            <div>
              <strong>{text.meal}</strong>
              <span>{text.mealMeta}</span>
            </div>
          </div>
        </div>
        <div className="land-device__card land-device__card--train">
          <small>{text.training}</small>
          <div className="land-device__row">
            <span className="land-device__icon"><Dumbbell size={18} /></span>
            <div>
              <strong>{text.workout}</strong>
              <span>{text.workoutMeta}</span>
            </div>
          </div>
          <span className="land-device__cta">{text.startWorkout}</span>
        </div>
      </div>
      <GlassChrome className="land-device__chip">
        <Check aria-hidden="true" size={15} />
        <span>{text.streak}</span>
      </GlassChrome>
    </div>
  )
}

/** The day as a line through time: food stops in saffron, the session in ember. */
function DayRibbon({ locale }: { locale: AppLocale }) {
  const text = copy[locale]
  return (
    <ol aria-label={text.dayLabel} className="land-ribbon">
      {text.ribbon.map((stop, index) => (
        <Reveal
          as="li"
          className={`land-ribbon__stop land-ribbon__stop--${stop.kind}`}
          delay={index * 70}
          key={stop.time}
        >
          <time>{stop.time}</time>
          <span aria-hidden="true" className="land-ribbon__node">
            {stop.kind === 'training' ? <Dumbbell size={16} /> : <UtensilsCrossed size={16} />}
          </span>
          <strong>{stop.title}</strong>
          <span>{stop.body}</span>
        </Reveal>
      ))}
    </ol>
  )
}

/** A tile's own small illustration, drawn from the sample month. */
function FeatureVisual({ index, locale }: { index: number; locale: AppLocale }) {
  const text = copy[locale]
  const number = (value: number) => formatNumber(value, locale)
  if (index === 1) {
    return (
      <div aria-hidden="true" className="land-mini-cal">
        {Array.from({ length: 30 }, (_, day) => {
          const n = day + 1
          const training = (SAMPLE_TRAINING_DAYS as readonly number[]).includes(n)
          const state = n < SAMPLE_DAY ? ' is-past' : n === SAMPLE_DAY ? ' is-today' : ''
          return <i className={`${training ? 'is-training' : ''}${state}`} key={n} />
        })}
      </div>
    )
  }
  if (index === 2) {
    return (
      <table aria-hidden="true" className="land-mini-log">
        <thead><tr><th>{text.setLog.set}</th><th>{text.setLog.kg}</th><th>{text.setLog.reps}</th></tr></thead>
        <tbody>
          {[[1, 40, 10], [2, 45, 8], [3, 45, 8]].map(([set, kg, reps]) => (
            <tr className={set === 3 ? 'is-live' : undefined} key={set}>
              <td>{number(set)}</td><td>{number(kg)}</td><td>{number(reps)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }
  if (index === 3) {
    return (
      <ul aria-hidden="true" className="land-mini-list">
        {text.shopping.map((item, row) => <li className={row < 2 ? 'is-done' : undefined} key={item}><i />{item}</li>)}
      </ul>
    )
  }
  if (index === 4) {
    return (
      <svg aria-hidden="true" className="land-mini-chart" preserveAspectRatio="none" viewBox="0 0 120 40">
        <polyline points="0,30 20,26 40,28 60,20 80,17 100,12 120,9" />
        <circle cx="120" cy="9" r="3" />
      </svg>
    )
  }
  return null
}

export function LandingPage({ locale }: { locale: AppLocale }) {
  const text = copy[locale]
  const [showTop, setShowTop] = useState(false)

  useEffect(() => {
    let frame = 0
    const update = () => setShowTop(window.scrollY > 640)
    const onScroll = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(update)
    }
    update()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', onScroll)
    }
  }, [])

  const stepNumber = (index: number) => formatNumber(index + 1, locale)

  return (
    <div className="public-page land">
      <PublicHeader locale={locale} />
      <main>
        <section className="land-hero">
          <div className="land-hero__copy">
            <p className="land-badge"><span aria-hidden="true" />{text.badge}</p>
            <h1>{text.title} <em>{text.accent}</em></h1>
            <p className="land-lead">{text.subtitle}</p>
            <div className="land-actions">
              <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-up')}>
                <span>{text.start}</span>
                <ArrowRight aria-hidden="true" className="directional-icon" size={18} />
              </Link>
              <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>
                <span>{text.sample}</span>
              </Link>
            </div>
            <ul className="land-trust">
              {text.trust.map((item) => (
                <li key={item}><Check aria-hidden="true" size={15} />{item}</li>
              ))}
            </ul>
          </div>

          <div className="land-stage">
            <MonthDial animated className="land-stage__dial" day={SAMPLE_DAY} trainingDays={SAMPLE_TRAINING_DAYS} />
            <TodayPreview locale={locale} />
            <ul aria-hidden="true" className="land-stage__legend">
              <li className="is-food">{text.legend.food}</li>
              <li className="is-training">{text.legend.training}</li>
              <li className="is-today">{text.legend.today}</li>
            </ul>
          </div>
        </section>

        <section aria-labelledby="land-day" className="land-day">
          <header className="land-day__head">
            <p className="land-eyebrow">{text.dayEyebrow}</p>
            <h2 id="land-day">{text.dayTitle}</h2>
            <p>{text.dayBody}</p>
          </header>
          <DayRibbon locale={locale} />
        </section>

        <section aria-labelledby="land-how" className="land-section land-how">
          <header className="land-section__head">
            <p className="land-eyebrow">{text.howEyebrow}</p>
            <h2 id="land-how">{text.howTitle}</h2>
          </header>
          <ol className="land-steps">
            {text.steps.map((step, index) => (
              <Reveal as="li" className="land-step" key={step.image}>
                <span aria-hidden="true" className="land-step__num">{stepNumber(index)}</span>
                <figure className="land-step__photo">
                  <img alt={step.alt} decoding="async" loading="lazy" src={step.image} />
                </figure>
                <div className="land-step__text">
                  <h3>{step.title}</h3>
                  <p>{step.body}</p>
                </div>
              </Reveal>
            ))}
          </ol>
        </section>

        <section aria-labelledby="land-features" className="land-section">
          <header className="land-section__head land-section__head--split">
            <p className="land-eyebrow">{text.featuresEyebrow}</p>
            <h2 id="land-features">{text.featuresTitle}</h2>
          </header>
          <ul className="land-features">
            {text.features.map(([title, body], index) => {
              const Icon = featureIcons[index] ?? Check
              return (
                <Reveal
                  as="li"
                  className={`land-feature land-feature--${index}`}
                  delay={(index % 3) * 70}
                  key={title}
                >
                  <span aria-hidden="true" className="land-feature__icon">
                    <Icon size={20} />
                  </span>
                  <h3>{title}</h3>
                  <p>{body}</p>
                  <FeatureVisual index={index} locale={locale} />
                </Reveal>
              )
            })}
          </ul>
        </section>

        <section aria-labelledby="land-faq" className="land-section land-faq">
          <header className="land-section__head">
            <p className="land-eyebrow">{text.faqEyebrow}</p>
            <h2 id="land-faq">{text.faqTitle}</h2>
            <p className="land-faq__more">
              <Link href={localizedPath(locale, '/pricing')}>{text.pricingLink} <ArrowRight aria-hidden="true" className="directional-icon" size={16} /></Link>
            </p>
          </header>
          <div className="land-faq__list">
            {text.faq.map(([question, answer]) => (
              <details key={question}>
                <summary>
                  <span>{question}</span>
                  <ChevronDown aria-hidden="true" size={18} />
                </summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="land-close" className="land-close">
          <div className="land-close__band">
            <span aria-hidden="true" className="land-close__numeral">{formatNumber(30, locale)}</span>
            <div className="land-close__copy">
              <p className="land-eyebrow">{text.finalKicker}</p>
              <h2 id="land-close">{text.finalTitle}</h2>
              <p>{text.finalBody}</p>
              <div className="land-actions">
                <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-up')}>
                  <span>{text.start}</span>
                  <ArrowRight aria-hidden="true" className="directional-icon" size={18} />
                </Link>
                <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>
                  <span>{text.sample}</span>
                </Link>
              </div>
            </div>
          </div>
          <p className="land-safety">
            <ShieldCheck aria-hidden="true" size={17} />
            <span>{text.safety}</span>
            <Link href={localizedPath(locale, '/safety')}>{text.safetyLink}</Link>
          </p>
        </section>
      </main>
      <PublicFooter locale={locale} />
      <button
        aria-label={text.top}
        className={`land-top glass-chrome${showTop ? ' is-visible' : ''}`}
        onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
        type="button"
      >
        <ArrowUp size={18} />
      </button>
    </div>
  )
}
