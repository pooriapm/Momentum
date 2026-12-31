import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, Clipboard, ClipboardPaste, ExternalLink, FileUp } from 'lucide-react'
import { type ChangeEvent, type ReactNode, useRef, useState } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { formatNumber } from '../../lib/format'
import { importOwnAiPlan, loadOwnAiPrompt, OwnAiError, type OwnAiImport } from '../../own-ai/own-ai-plan'
import { localizedPath } from '../../router/route-utils'
import { Textarea } from '../../ui/FormControls'
import { Notice } from '../../ui/feedback'
import { Page, PageHeader } from '../../ui/layout'
import { Button, PageSkeleton } from '../../ui/primitives'
import { MonthLine } from '../../ui/Strokes'
import './build-plan.css'

const ASSISTANTS = [
  { name: 'ChatGPT', url: 'https://chatgpt.com/' },
  { name: 'Claude', url: 'https://claude.ai/new' },
  { name: 'Gemini', url: 'https://gemini.google.com/app' },
  { name: 'DeepSeek', url: 'https://chat.deepseek.com/' },
] as const

/** Far above any real plan file (about 20 KB); keeps a wrong file from being read into memory. */
const MAX_FILE_BYTES = 400_000

type CopyTarget = 'prompt' | 'repair'

function errorText(error: unknown, fa: boolean): string {
  switch (error instanceof OwnAiError ? error.code : '') {
    case 'ALPHA_NOT_INVITED':
      return fa ? 'Momentum هنوز فقط برای دعوت‌شده‌ها باز است و حساب تو در این فهرست نیست.' : 'Momentum is still open to invited people only, and your account is not on that list yet.'
    case 'SAFETY_BLOCKED':
      return fa ? 'با شرایط سلامتی که ثبت کرده‌ای، برنامه‌ریزی خودکار برایت مناسب نیست.' : 'Automated planning is not suitable for the health details on your account.'
    case 'onboarding_incomplete':
      return fa ? 'اول پرسش‌های شروع را کامل کن تا متن مخصوص خودت نوشته شود.' : 'Finish the setup questions first, so the text can be written for you.'
    case 'consent_update_required':
      return fa ? 'متن قوانین تازه شده است. از تنظیمات دوباره تایید کن و برگرد.' : 'The legal documents were updated. Confirm them in Settings, then come back.'
    case 'TARGETS_INPUT_MISSING':
      return fa ? 'برای محاسبه‌ی هدف روزانه، سن، قد و وزن لازم است. از تنظیمات کاملشان کن.' : 'Your age, height and weight are needed to work out the daily targets. Add them in Settings.'
    default:
      return fa ? 'ارتباط با Momentum برقرار نشد. اینترنت را بررسی کن و دوباره بزن.' : 'Momentum could not be reached. Check your connection and try again.'
  }
}

type ImportProblem = Extract<OwnAiImport, { status: 'needs_changes' }>

function problemText(problem: ImportProblem, fa: boolean): string {
  switch (problem.reason) {
    case 'empty':
      return fa ? 'فایل خالی است.' : 'The file is empty.'
    case 'no_json':
      return fa ? 'در این متن برنامه‌ای پیدا نشد. فایل momentum-plan.json یا کل جواب هوش مصنوعی را بگذار.' : 'No plan was found in this text. Add momentum-plan.json, or the AI’s whole answer.'
    case 'cut_off':
      return fa ? 'جواب هوش مصنوعی نصفه مانده است. پیام زیر را در همان گفتگو بفرست تا کاملش را بدهد.' : 'The AI’s answer stopped halfway. Send the message below in the same chat to get the full file.'
    case 'malformed':
      return fa ? 'ساختار فایل خراب است. پیام زیر را در همان گفتگو بفرست تا فایل را درست کند.' : 'The file is not readable. Send the message below in the same chat to get a clean one.'
    case 'outdated':
      return fa ? 'این فایل با برنامه‌ی هفتگی فعلی‌ات جور نیست. یک متن تازه بگیر و دوباره بساز.' : 'This file no longer fits your current week. Get a fresh text and build it again.'
    case 'needs_changes': {
      const labels = fa
        ? { food: 'غذا', training: 'تمرین', days: 'روزهای ماه', text: 'متن‌ها' }
        : { food: 'food', training: 'training', days: 'the days', text: 'the text' }
      const areas = problem.areas.map((area) => labels[area]).join(fa ? '، ' : ', ')
      return fa
        ? `فایل خوانده شد، ولی ${formatNumber(problem.issue_count, 'fa')} مورد باید اصلاح شود (${areas}). پیام زیر همه‌ی موردها را به هوش مصنوعی‌ات می‌گوید.`
        : `The file was read, but ${problem.issue_count} ${problem.issue_count === 1 ? 'thing needs' : 'things need'} fixing (${areas}). The message below tells your AI exactly what.`
    }
  }
}

type StepNumber = 1 | 2 | 3

/** Which step was reached, so coming back from the AI's tab lands on the right one. Nothing else is kept. */
const STEP_KEY = 'momentum.build-plan.step'

function readStep(): StepNumber {
  try {
    const value = Number(sessionStorage.getItem(STEP_KEY))
    return value === 2 || value === 3 ? value : 1
  } catch {
    return 1
  }
}

function Step({ number, current, title, locale, onOpen, children }: {
  number: StepNumber
  current: StepNumber
  title: string
  locale: AppLocale
  onOpen: (step: StepNumber) => void
  children: ReactNode
}) {
  const open = number === current
  return (
    <li aria-current={open ? 'step' : undefined} className="build-plan-step">
      <h2>
        <button aria-expanded={open} onClick={() => onOpen(number)} type="button">
          <span className="build-plan-step__number">{number < current ? <Check aria-hidden="true" size={18} /> : formatNumber(number, locale)}</span>
          <span>{title}</span>
        </button>
      </h2>
      {open ? <div className="build-plan-step__body">{children}</div> : null}
    </li>
  )
}

/** The free path: Momentum's prompt, the user's own AI, and the file coming back as a full plan. */
export function BuildPlanPage({ locale, hasPlan = false, preview = false }: { locale: AppLocale; hasPlan?: boolean; preview?: boolean }) {
  const fa = locale === 'fa'
  const online = useOnlineStatus()
  const queryClient = useQueryClient()
  const promptQuery = useQuery({
    queryKey: ['own-ai-prompt'],
    queryFn: loadOwnAiPrompt,
    enabled: !preview,
    // The prompt carries today's date and the current profile.
    gcTime: 0,
    staleTime: 0,
    refetchOnWindowFocus: false,
    retry: (count, error) => count < 1 && !(error instanceof OwnAiError && error.code !== 'unknown'),
  })
  const [step, setStep] = useState<StepNumber>(readStep)
  const [typing, setTyping] = useState(false)
  const [copied, setCopied] = useState<CopyTarget | null>(null)
  const [copyFailed, setCopyFailed] = useState(false)
  const [answer, setAnswer] = useState('')
  const [fileName, setFileName] = useState('')
  const [sending, setSending] = useState(false)
  const [error, setError] = useState('')
  const [problem, setProblem] = useState<ImportProblem | null>(null)
  const [done, setDone] = useState(false)
  const replacedPlan = useRef(hasPlan)
  const data = promptQuery.data

  function openStep(next: StepNumber) {
    setStep(next)
    try { sessionStorage.setItem(STEP_KEY, String(next)) } catch { /* private mode */ }
  }

  async function copy(target: CopyTarget, text: string) {
    setCopyFailed(false)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(target)
      if (target === 'prompt') openStep(2)
    } catch {
      setCopied(null)
      setCopyFailed(true)
    }
  }

  function download(text: string) {
    const url = URL.createObjectURL(new Blob([text], { type: 'text/plain;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = 'momentum-prompt.txt'
    link.click()
    window.setTimeout(() => URL.revokeObjectURL(url), 1_000)
    openStep(2)
  }

  /** The answer is usually still on the clipboard; where the browser says no, there is a box to paste into. */
  async function pasteAnswer() {
    clearResult()
    let text = ''
    try { text = await navigator.clipboard.readText() } catch { /* not allowed or not supported */ }
    if (!text.trim()) { setTyping(true); return }
    setAnswer(text)
    setFileName('')
    await send(text)
  }

  function clearResult() {
    setError('')
    setProblem(null)
  }

  async function readFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    clearResult()
    if (file.size > MAX_FILE_BYTES) {
      setError(fa ? 'این فایل برای یک برنامه خیلی بزرگ است. فایل momentum-plan.json را انتخاب کن.' : 'This file is too big to be a plan. Choose momentum-plan.json.')
      return
    }
    try {
      const text = await file.text()
      setAnswer(text)
      setFileName(file.name)
      await send(text)
    } catch {
      setError(fa ? 'فایل خوانده نشد. دوباره انتخابش کن.' : 'The file could not be read. Choose it again.')
    }
  }

  async function send(text = answer) {
    if (sending || !text.trim()) return
    clearResult()
    setCopied(null)
    setSending(true)
    try {
      const result = await importOwnAiPlan(text)
      if (result.status === 'needs_changes') {
        setProblem(result)
        return
      }
      setDone(true)
      openStep(1)
      trackProductEvent({ ...eventContext(locale, undefined, 'external'), event_name: 'plan_activated', surface: 'onboarding', action_kind: 'plan', outcome: 'activated' })
      await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
    } catch (reason) {
      setError(errorText(reason, fa))
    } finally {
      setSending(false)
    }
  }

  if (done) {
    return (
      <Page name="build-plan">
        <div className="build-plan-done">
          <MonthLine day={1} label={fa ? 'روز اول از سی روز' : 'Day one of thirty'} />
          <h1>{fa ? 'برنامه‌ی سی‌روزه‌ات آماده است' : 'Your thirty-day plan is ready'}</h1>
          <p role="status">{replacedPlan.current
            ? (fa ? 'وعده‌ها، تمرین‌ها و فهرست خرید از امروز چیده شدند. برنامه‌ی قبلی در تاریخچه می‌ماند.' : 'Meals, workouts and the shopping list start today. Your earlier plan stays in history.')
            : (fa ? 'وعده‌ها، تمرین‌ها و فهرست خرید از امروز چیده شدند.' : 'Meals, workouts and the shopping list start today.')}</p>
          <div className="build-plan-actions">
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/app/today')}>{fa ? 'دیدن امروز' : 'See today'}</Link>
            <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/plan')}>{fa ? 'دیدن کل ماه' : 'See the month'}</Link>
          </div>
        </div>
      </Page>
    )
  }

  if (promptQuery.isLoading && !preview) return <PageSkeleton />

  return (
    <Page name="build-plan">
      <PageHeader
        description={fa
          ? 'Momentum یک متن آماده می‌دهد، هوش مصنوعی خودت سی روز را می‌چیند و جوابش این‌جا برنامه می‌شود. رایگان است.'
          : 'Momentum gives you a ready text, your own AI arranges the thirty days, and its answer becomes your plan here. It is free.'}
        title={fa ? 'برنامه‌ی سی روزت را بساز' : 'Build your thirty days'}
      />
      {hasPlan ? <Notice live={false}>{fa ? 'برنامه‌ی فعلی‌ات تا وقتی فایل تازه تایید نشود عوض نمی‌شود.' : 'Your current plan stays as it is until a new file is accepted.'}</Notice> : null}
      {!online ? <Notice tone="warning">{fa ? 'اینترنت قطع است' : 'You are offline'}</Notice> : null}
      {preview ? (
        <Notice action={<Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-up')}>{fa ? 'ساخت حساب رایگان' : 'Create a free account'}</Link>} live={false}>
          {fa ? 'متن از روی پاسخ‌های خودت نوشته می‌شود، پس اول یک حساب لازم داری' : 'The text is written from your own answers, so you need an account first'}
        </Notice>
      ) : null}
      {promptQuery.isError ? (
        <Notice action={<Button loading={promptQuery.isFetching} onClick={() => void promptQuery.refetch()} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button>} tone="error">
          {errorText(promptQuery.error, fa)}
        </Notice>
      ) : null}

      {data ? (
        <ol className="build-plan-steps">
          <Step current={step} locale={locale} number={1} onOpen={openStep} title={fa ? 'متن آماده را کپی کن' : 'Copy the ready text'}>
            <ul className="build-plan-targets">
              <li><strong>{formatNumber(data.targets.calories, locale)}</strong> {fa ? 'کالری در روز' : 'kcal a day'}</li>
              <li><strong>{formatNumber(data.targets.protein_g, locale)}</strong> {fa ? 'گرم پروتیین' : 'g protein'}</li>
              <li><strong>{formatNumber(data.targets.meals_per_day, locale)}</strong> {fa ? 'وعده در روز' : 'meals a day'}</li>
              <li><strong>{formatNumber(data.targets.training_days_per_week, locale)}</strong> {fa ? 'روز تمرین در هفته' : 'training days a week'}</li>
            </ul>
            <div className="build-plan-actions">
              <Button onClick={() => void copy('prompt', data.prompt)}><Clipboard size={18} />{fa ? 'کپی متن' : 'Copy the text'}</Button>
              <Link className="text-button" href={localizedPath(locale, '/onboarding/review')}>{fa ? 'اول پاسخ‌هایم را ببینم' : 'Check my answers first'}</Link>
            </div>
            <p className="build-plan-hint">{fa
              ? 'سن، قد، وزن، هدف، غذاها و محدودیت‌های تمرینت در متن هست و با کپی کردن، خودت آن را به یک ابزار بیرونی می‌دهی. نام و ایمیلت در آن نیست.'
              : 'The text has your age, height, weight, goal, food choices and training limits, and by copying it you hand them to an outside tool yourself. Your name and email are not in it.'}</p>
            {copyFailed ? <Notice action={<Button onClick={() => download(data.prompt)} variant="secondary">{fa ? 'دانلود متن' : 'Download the text'}</Button>} tone="error">{fa ? 'مرورگر اجازه‌ی کپی نداد' : 'The browser blocked copying'}</Notice> : null}
            <details className="build-plan-details">
              <summary>{fa ? 'دیدن متن' : 'See the text'}</summary>
              <pre dir="ltr" tabIndex={0}>{data.prompt}</pre>
            </details>
          </Step>

          <Step current={step} locale={locale} number={2} onOpen={openStep} title={fa ? 'به هوش مصنوعی‌ات بده' : 'Give it to your AI'}>
            <p>{copied === 'prompt' ? (fa ? 'متن کپی شد. ' : 'The text is copied. ') : ''}{fa
              ? 'یکی را باز کن، متن را در یک گفتگوی تازه بچسبان و بفرست. جوابش چند دقیقه طول می‌کشد.'
              : 'Open one of these, paste the text in a new chat and send it. The answer takes a few minutes.'}</p>
            <ul className="build-plan-assistants">
              {ASSISTANTS.map((assistant) => (
                <li key={assistant.name}><a className="orbit-button orbit-button--secondary" href={assistant.url} rel="noreferrer noopener" target="_blank">{assistant.name}<ExternalLink aria-hidden="true" size={16} /></a></li>
              ))}
            </ul>
            <p className="build-plan-hint">{fa ? 'هر هوش مصنوعی دیگری هم می‌شود. اگر غذای خاصی می‌خواهی، زیر متن بنویس.' : 'Any other AI works too. Want something special? Write it below the text.'}</p>
            <Button onClick={() => openStep(3)}>{fa ? 'جواب را گرفتم' : 'I have the answer'}</Button>
          </Step>

          <Step current={step} locale={locale} number={3} onOpen={openStep} title={fa ? 'جواب را برگردان' : 'Bring the answer back'}>
            <p>{fa ? 'کل جواب را کپی کن و این دکمه را بزن. اگر فایل داد، خود فایل را انتخاب کن.' : 'Copy the whole answer and press this button. If you got a file, choose the file.'}</p>
            <div className="build-plan-actions">
              <Button disabled={!online} loading={sending} onClick={() => void pasteAnswer()}><ClipboardPaste size={18} />{sending ? (fa ? 'در حال ساخت برنامه' : 'Building your plan') : (fa ? 'چسباندن جواب' : 'Paste the answer')}</Button>
              <label className={`orbit-button orbit-button--secondary build-plan-file${sending ? ' is-busy' : ''}`}>
                <FileUp aria-hidden="true" size={18} />{fa ? 'انتخاب فایل' : 'Choose a file'}
                <input accept=".json,.txt,.md,application/json,text/plain" disabled={sending || !online} onChange={(event) => void readFile(event)} type="file" />
              </label>
            </div>
            {fileName ? <p className="build-plan-hint"><bdi>{fileName}</bdi></p> : null}
            {typing ? (
              <>
                <Textarea
                  dir="ltr"
                  disabled={sending}
                  label={fa ? 'جواب را این‌جا بچسبان' : 'Paste the answer here'}
                  onChange={(event) => { setAnswer(event.target.value); setFileName(''); clearResult() }}
                  rows={5}
                  value={fileName ? '' : answer}
                />
                <Button disabled={!answer.trim() || !online} loading={sending} onClick={() => void send()} variant="secondary">{fa ? 'ساخت برنامه' : 'Build the plan'}</Button>
              </>
            ) : <button className="text-button" onClick={() => setTyping(true)} type="button">{fa ? 'خودم می‌چسبانم' : 'Paste it by hand'}</button>}
            {error ? <Notice tone="error">{error}</Notice> : null}
            {problem ? (
              <div className="build-plan-problem">
                <Notice tone="warning">{problemText(problem, fa)}</Notice>
                {problem.repair_prompt ? (
                  <>
                    <Button onClick={() => void copy('repair', problem.repair_prompt!)} variant="secondary">
                      {copied === 'repair' ? <Check size={18} /> : <Clipboard size={18} />}{copied === 'repair' ? (fa ? 'کپی شد، در همان گفتگو بفرست' : 'Copied. Send it in the same chat') : (fa ? 'کپی پیام اصلاح' : 'Copy the fix message')}
                    </Button>
                    <details className="build-plan-details">
                      <summary>{fa ? 'دیدن پیام اصلاح' : 'See the fix message'}</summary>
                      <pre dir="ltr" tabIndex={0}>{problem.repair_prompt}</pre>
                    </details>
                  </>
                ) : problem.reason === 'outdated' ? (
                  <Button onClick={() => { clearResult(); setAnswer(''); setFileName(''); void promptQuery.refetch(); openStep(1) }} variant="secondary">{fa ? 'گرفتن متن تازه' : 'Get a fresh text'}</Button>
                ) : null}
              </div>
            ) : null}
          </Step>
        </ol>
      ) : null}
    </Page>
  )
}
