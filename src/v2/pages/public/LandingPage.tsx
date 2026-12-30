import { ArrowUp, Plus } from 'lucide-react'
import { Button as GlassButton, Glass } from 'glisse'
import { useEffect, useState } from 'react'
import { Link } from 'wouter'
import { hasStoredSession } from '../../../platform/auth/stored-session'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { formatNumber } from '../../lib/format'
import { localizedPath } from '../../router/route-utils'
import { PublicFooter, PublicHeader } from '../../components/PublicChrome'
import { SceneVideo } from '../../components/SceneVideo'
import { MonthLine } from '../../ui/Strokes'
import { Reveal } from '../../ui/Reveal'
import './landing.css'

const copy = {
  fa: {
    title: 'یک ماه غذا و تمرین،',
    accent: 'چیده‌شده برای خودت',
    subtitle: 'هدف، غذاهای دلخواه و روزهای تمرینت را بگو. Momentum یک پرامپت آماده می‌دهد، هوش مصنوعی خودت برنامه را می‌چیند و همه‌ی وعده‌ها و تمرین‌های سی روز در حسابت می‌نشیند. رایگان.',
    start: 'برنامه‌ام را بساز',
    sample: 'دیدن نمونه',
    preview: {
      label: 'نمونه صفحه امروز در Momentum',
      drag: 'روی خط ماه بکش و هر روز را ببین',
      workouts: [
        { name: 'قدرتی پایین‌تنه', meta: '۶ حرکت · ۴۸ دقیقه' },
        { name: 'پشت و بازو', meta: '۶ حرکت · ۴۵ دقیقه' },
        { name: 'سینه و سرشانه', meta: '۵ حرکت · ۴۲ دقیقه' },
        { name: 'لگن و پشت پا', meta: '۶ حرکت · ۵۰ دقیقه' },
      ],
      rest: 'روز استراحت',
      restMeta: 'اگر خواستی، کمی پیاده‌روی آرام',
      lunch: 'ناهار',
      meal: 'مرغ زعفرانی، برنج و سالاد شیرازی',
    },
    dayTitle: 'هر روز، از قبل چیده شده',
    dayBody: 'صبح که برنامه را باز کنی، روز جلویت است: چه بخوری، کی تمرین کنی، و بعدش چه. لازم نیست هر روز از نو تصمیم بگیری.',
    dayLabel: 'نمونه یک روز در برنامه',
    ribbon: [
      { time: '۰۷:۳۰', kind: 'food', title: 'صبحانه', body: 'املت سبزیجات و نان سنگک' },
      { time: '۱۰:۳۰', kind: 'food', title: 'میان‌وعده', body: 'ماست یونانی و گردو' },
      { time: '۱۳:۰۰', kind: 'food', title: 'ناهار', body: 'مرغ زعفرانی و سالاد شیرازی' },
      { time: '۱۸:۰۰', kind: 'training', title: 'تمرین', body: 'قدرتی پایین‌تنه · ۴۸ دقیقه' },
      { time: '۲۰:۳۰', kind: 'food', title: 'شام', body: 'عدس‌پلو با ماست' },
    ],
    howTitle: 'سه قدم تا یک ماه منظم',
    steps: [
      {
        title: 'از زندگی‌ات بگو',
        body: 'هدف، غذاهای مورد علاقه، چیزهایی که نمی‌خوری و روزهایی که برای تمرین وقت داری.',
        image: '/landing/tahchin.webp',
        alt: 'ته‌چین زعفرانی با زرشک در بشقاب سفید',
      },
      {
        title: 'برنامه سی‌روزه‌ات را بگیر',
        body: 'پرامپت آماده‌ی Momentum را به هوش مصنوعی خودت بده و فایلش را برگردان. وعده‌ها، تمرین‌ها و فهرست خرید کل ماه ساخته می‌شود.',
        image: '/landing/kettlebell.webp',
        alt: 'دستی که کتل‌بل را از زمین بلند می‌کند',
      },
      {
        title: 'هر روز دنبالش کن',
        body: 'امروز را باز کن و وعده و تمرین بعدی را ببین. یک روز جا ماند؟ بقیه ماه سر جایش است.',
        image: '/landing/run.webp',
        alt: 'دویدن در نور طلایی آفتاب',
      },
    ],
    featuresTitle: 'هر چیزی که برای این ماه لازم داری',
    features: [
      ['امروز', 'وعده بعدی و تمرین همان روز، بدون اینکه هر روز از نو تصمیم بگیری.'],
      ['تقویم ماه', 'روزهای تمرین و استراحت، برنامه غذایی و تمرینی، همه در یک تقویم.'],
      ['ثبت تمرین', 'ست، وزنه، تکرار، شدت و استراحت را همان موقع تمرین ثبت کن.'],
      ['فهرست خرید', 'مواد لازم برای وعده‌های ماه، آماده برای خرید.'],
      ['روند پیشرفت', 'وزن، پایبندی، ریکاوری و گزارش هفتگی، هفته به هفته.'],
      ['ماه بعد', 'وقتی دوره تمام شد، برنامه بعدی از همین ماه ساخته می‌شود؛ نه از صفر.'],
    ],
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
    finalTitle: 'این ماه را با یک برنامه شروع کن',
    finalBody: 'چند سوال درباره‌ی خودت، یک پرامپت آماده، و برنامه‌ی غذا و تمرین سی‌روزه‌ات. رایگان.',
    top: 'بازگشت به بالا',
  },
  en: {
    title: 'A month of meals and workouts,',
    accent: 'planned around you',
    subtitle: 'Tell Momentum your goal, the food you like, and the days you can train. It gives you a ready prompt, your own AI arranges the plan, and thirty days of meals and workouts land in your account. Free.',
    start: 'Build my plan',
    sample: 'See a sample',
    preview: {
      label: 'Sample of the Momentum Today screen',
      drag: 'Drag along the month to see each day',
      workouts: [
        { name: 'Lower-body strength', meta: '6 exercises · 48 min' },
        { name: 'Back and arms', meta: '6 exercises · 45 min' },
        { name: 'Chest and shoulders', meta: '5 exercises · 42 min' },
        { name: 'Hips and hamstrings', meta: '6 exercises · 50 min' },
      ],
      rest: 'Rest day',
      restMeta: 'A gentle walk, if you like',
      lunch: 'Lunch',
      meal: 'Saffron chicken, rice and Shirazi salad',
    },
    dayTitle: 'Every day, already laid out',
    dayBody: 'Open the plan in the morning and the day is there: what to eat, when to train, what comes next. No deciding from scratch.',
    dayLabel: 'A sample day in the plan',
    ribbon: [
      { time: '07:30', kind: 'food', title: 'Breakfast', body: 'Herb omelette, sangak bread' },
      { time: '10:30', kind: 'food', title: 'Snack', body: 'Greek yoghurt and walnuts' },
      { time: '13:00', kind: 'food', title: 'Lunch', body: 'Saffron chicken, Shirazi salad' },
      { time: '18:00', kind: 'training', title: 'Training', body: 'Lower-body strength · 48 min' },
      { time: '20:30', kind: 'food', title: 'Dinner', body: 'Lentil rice with yoghurt' },
    ],
    howTitle: 'Three steps to a steady month',
    steps: [
      {
        title: 'Tell us about your life',
        body: 'Your goal, the food you like, what you can’t eat, and the days you have time to train.',
        image: '/landing/tahchin.webp',
        alt: 'A saffron rice cake with barberries on a white plate',
      },
      {
        title: 'Get your thirty-day plan',
        body: 'Give Momentum’s ready prompt to your own AI and bring its file back. Meals, workouts and the shopping list are built for the whole month.',
        image: '/landing/kettlebell.webp',
        alt: 'A hand lifting a kettlebell from the floor',
      },
      {
        title: 'Follow it day by day',
        body: 'Open Today for the next meal and session. Missed a day? The rest of the month is still there.',
        image: '/landing/run.webp',
        alt: 'A runner in golden sunlight',
      },
    ],
    featuresTitle: 'Everything this month needs',
    features: [
      ['Today', 'The next meal and that day’s session, so you don’t redecide the day.'],
      ['Month calendar', 'Training and rest days, nutrition and workouts, on one calendar.'],
      ['Workout logging', 'Log sets, weight, reps, effort, and rest while you train.'],
      ['Shopping list', 'What the month’s meals need, ready to shop.'],
      ['Progress', 'Weight, consistency, recovery, and a weekly report, week by week.'],
      ['Next month', 'When the period ends, the next plan builds on this one, not a blank page.'],
    ],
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
    finalTitle: 'Start this month with a plan',
    finalBody: 'A few questions about you, one ready prompt, and your thirty-day food and training plan. Free.',
    top: 'Back to top',
  },
} as const

// Photos in /landing are real and free for commercial use (unsplash.com/license):
// tahchin gLqQ1w-7Yps, kettlebell Q2C6MpQb6KQ, run 1-nuy7fD3fw.

/** Three sessions a week: the sample month the whole page draws from. */
const SAMPLE_TRAINING_DAYS = [2, 4, 6, 9, 11, 13, 16, 18, 20, 23, 25, 27, 30] as const
const SAMPLE_DAY = 11
const SAMPLE_VIDEOS = ['goblet-squat', 'dumbbell-row', 'barbell-bench-press', 'romanian-deadlift'] as const
/** A rest day stays in the same studio, so dragging along the month never changes the light. */
const REST_VIDEO = 'brisk-walk'

function prefersReducedMotion() {
  return window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
}

/** The product in one gesture: drag along the month and each day is already there. */
function SampleMonth({ locale }: { locale: AppLocale }) {
  const text = copy[locale].preview
  const [day, setDay] = useState(SAMPLE_DAY)
  const session = (SAMPLE_TRAINING_DAYS as readonly number[]).indexOf(day)
  const training = session >= 0
  const workout = text.workouts[session % text.workouts.length]
  const dayLabel = locale === 'fa' ? `روز ${formatNumber(day, locale)} از ${formatNumber(30, locale)}` : `Day ${day} of 30`
  return (
    <div className="land-month">
      <MonthLine
        day={SAMPLE_DAY}
        label={text.drag}
        onSelect={setDay}
        selected={day}
        trainingDays={SAMPLE_TRAINING_DAYS}
        valueText={`${dayLabel}، ${training ? workout.name : text.rest}`}
      />
      <p aria-hidden="true" className="land-month__hint">{text.drag}</p>
      <div aria-label={text.label} className="stage land-stage" role="img">
        <div className="stage__scene">
          <SceneVideo id={training ? SAMPLE_VIDEOS[session % SAMPLE_VIDEOS.length]! : REST_VIDEO} />
        </div>
        <Glass className="stage__glass land-stage__glass" variant="regular">
          <p>{dayLabel}</p>
          <strong>{training ? workout.name : text.rest}</strong>
          <p>{training ? workout.meta : text.restMeta}</p>
          <p className="land-stage__meal"><span>{text.lunch}</span>{text.meal}</p>
        </Glass>
      </div>
    </div>
  )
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

  const signedIn = hasStoredSession()
  const actions = (
    <div className="land-actions">
      <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, signedIn ? '/app/today' : '/auth/sign-up')}>{signedIn ? (locale === 'fa' ? 'رفتن به برنامه‌ی من' : 'Open my plan') : text.start}</Link>
      {signedIn ? null : <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/today?preview=1')}>{text.sample}</Link>}
    </div>
  )

  return (
    <div className="public-page land">
      <PublicHeader locale={locale} />
      <main>
        <section className="land-hero">
          <h1>{text.title} <span>{text.accent}</span></h1>
          <p>{text.subtitle}</p>
          {actions}
          <SampleMonth locale={locale} />
        </section>

        <section aria-labelledby="land-day" className="land-section land-day">
          <header>
            <h2 id="land-day">{text.dayTitle}</h2>
            <p>{text.dayBody}</p>
          </header>
          <ol aria-label={text.dayLabel}>
            {text.ribbon.map((stop) => (
              <li className={stop.kind === 'training' ? 'is-training' : undefined} key={stop.time}>
                <time>{stop.time}</time>
                <strong>{stop.title}</strong>
                <span>{stop.body}</span>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="land-how" className="land-section">
          <h2 id="land-how">{text.howTitle}</h2>
          <ol className="land-steps">
            {text.steps.map((step, index) => (
              <Reveal as="li" className="land-step" delay={index * 70} key={step.image}>
                <img alt={step.alt} decoding="async" loading="lazy" src={step.image} />
                <h3>{step.title}</h3>
                <p>{step.body}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        <section aria-labelledby="land-features" className="land-section">
          <h2 id="land-features">{text.featuresTitle}</h2>
          <ul className="land-features">
            {text.features.map(([title, body]) => (
              <li className="land-feature" key={title}><h3>{title}</h3><p>{body}</p></li>
            ))}
          </ul>
        </section>

        <section aria-labelledby="land-faq" className="land-section land-faq">
          <header>
            <h2 id="land-faq">{text.faqTitle}</h2>
            <Link className="text-button" href={localizedPath(locale, '/pricing')}>{text.pricingLink}</Link>
          </header>
          <div>
            {text.faq.map(([question, answer]) => (
              <details key={question}>
                <summary><span>{question}</span><Plus aria-hidden="true" size={18} strokeWidth={1.5} /></summary>
                <p>{answer}</p>
              </details>
            ))}
          </div>
        </section>

        <section aria-labelledby="land-close" className="land-section land-close">
          <MonthLine day={1} label={text.finalTitle} trainingDays={SAMPLE_TRAINING_DAYS} />
          <h2 id="land-close">{text.finalTitle}</h2>
          <p>{text.finalBody}</p>
          {actions}
          <p className="land-safety">{text.safety} <Link href={localizedPath(locale, '/safety')}>{text.safetyLink}</Link></p>
        </section>
      </main>
      <PublicFooter locale={locale} />
      <GlassButton
        aria-label={text.top}
        className={`land-top${showTop ? ' is-visible' : ''}`}
        icon={<ArrowUp />}
        onClick={() => window.scrollTo({ top: 0, behavior: prefersReducedMotion() ? 'auto' : 'smooth' })}
        size="lg"
        tabIndex={showTop ? undefined : -1}
      />
    </div>
  )
}
