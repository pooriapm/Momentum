import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, CheckCircle2, Clipboard, Download, ExternalLink, FileUp, Sparkles } from 'lucide-react'
import { type ChangeEvent, type ReactNode, useRef, useState } from 'react'
import { Link } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { formatNumber } from '../../lib/format'
import { importOwnAiPlan, loadOwnAiPrompt, OwnAiError, type OwnAiImport } from '../../own-ai/own-ai-plan'
import { localizedPath } from '../../router/route-utils'
import { Checkbox, Textarea } from '../../ui/FormControls'
import { Notice } from '../../ui/feedback'
import { Page, PageHeader } from '../../ui/layout'
import { Button, ContentCard, PageSkeleton, StatusPill } from '../../ui/primitives'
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
      return fa ? 'اول پرسش‌های شروع را کامل کن تا پرامپت مخصوص خودت ساخته شود.' : 'Finish the setup questions first, so the prompt can be made for you.'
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
      return fa ? 'این فایل با برنامه‌ی هفتگی فعلی‌ات جور نیست. یک پرامپت تازه بگیر و دوباره بساز.' : 'This file no longer fits your current week. Get a fresh prompt and build it again.'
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

function Step({ number, title, locale, children }: { number: number; title: string; locale: AppLocale; children: ReactNode }) {
  return (
    <li>
      <ContentCard className="build-plan-step">
        <span aria-hidden="true" className="build-plan-step__number">{formatNumber(number, locale)}</span>
        <div className="build-plan-step__body">
          <h2>{title}</h2>
          {children}
        </div>
      </ContentCard>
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
  const [accepted, setAccepted] = useState(false)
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

  async function copy(target: CopyTarget, text: string) {
    setCopyFailed(false)
    try {
      await navigator.clipboard.writeText(text)
      setCopied(target)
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
        <ContentCard className="build-plan-done">
          <CheckCircle2 aria-hidden="true" size={40} />
          <h1>{fa ? 'برنامه‌ی سی‌روزه‌ات آماده است' : 'Your thirty-day plan is ready'}</h1>
          <p role="status">{replacedPlan.current
            ? (fa ? 'وعده‌ها، تمرین‌ها و فهرست خرید از امروز چیده شدند. برنامه‌ی قبلی در تاریخچه می‌ماند.' : 'Meals, workouts and the shopping list start today. Your earlier plan stays in history.')
            : (fa ? 'وعده‌ها، تمرین‌ها و فهرست خرید از امروز چیده شدند.' : 'Meals, workouts and the shopping list start today.')}</p>
          <div className="build-plan-actions">
            <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/app/today')}>{fa ? 'دیدن امروز' : 'See today'}</Link>
            <Link className="orbit-button orbit-button--secondary" href={localizedPath(locale, '/app/plan')}>{fa ? 'دیدن کل ماه' : 'See the month'}</Link>
          </div>
        </ContentCard>
      </Page>
    )
  }

  if (promptQuery.isLoading && !preview) return <PageSkeleton />

  return (
    <Page name="build-plan">
      <PageHeader
        actions={<StatusPill tone="success">{fa ? 'رایگان' : 'Free'}</StatusPill>}
        description={fa
          ? 'Momentum هدف روزانه، غذاها و حرکت‌های مناسبت را حساب کرده است. هوش مصنوعی خودت آن‌ها را در یک ماه می‌چیند و ما از روی فایلش همه‌چیز را در حسابت می‌سازیم.'
          : 'Momentum has worked out your daily targets and the foods and exercises that fit you. Your own AI arranges them into a month, and we build everything in your account from its file.'}
        title={fa ? 'ساخت برنامه با هوش مصنوعی خودت' : 'Build your plan with your own AI'}
      />
      {hasPlan ? <Notice live={false}>{fa ? 'برنامه‌ی فعلی‌ات تا وقتی فایل تازه تایید نشود عوض نمی‌شود.' : 'Your current plan stays as it is until a new file is accepted.'}</Notice> : null}
      {!online ? <Notice tone="warning">{fa ? 'آفلاین هستی. برای گرفتن پرامپت و فرستادن فایل به اینترنت وصل شو.' : 'You are offline. Connect to get the prompt and send the file.'}</Notice> : null}
      {preview ? (
        <Notice action={<Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-up')}>{fa ? 'ساخت حساب رایگان' : 'Create a free account'}</Link>} live={false}>
          {fa ? 'پرامپت از روی پاسخ‌های خودت ساخته می‌شود، پس اول یک حساب لازم داری.' : 'The prompt is made from your own answers, so you need an account first.'}
        </Notice>
      ) : null}
      {promptQuery.isError ? (
        <Notice action={<Button loading={promptQuery.isFetching} onClick={() => void promptQuery.refetch()} variant="secondary">{fa ? 'تلاش دوباره' : 'Try again'}</Button>} tone="error">
          {errorText(promptQuery.error, fa)}
        </Notice>
      ) : null}

      {data ? (
        <ol className="build-plan-steps">
          <Step locale={locale} number={1} title={fa ? 'پرامپت مخصوص خودت را بردار' : 'Take the prompt made for you'}>
            <ul className="build-plan-targets">
              <li><strong>{formatNumber(data.targets.calories, locale)}</strong> {fa ? 'کالری در روز' : 'kcal a day'}</li>
              <li><strong>{formatNumber(data.targets.protein_g, locale)}</strong> {fa ? 'گرم پروتیین' : 'g protein'}</li>
              <li><strong>{formatNumber(data.targets.meals_per_day, locale)}</strong> {fa ? 'وعده در روز' : 'meals a day'}</li>
              <li><strong>{formatNumber(data.targets.training_days_per_week, locale)}</strong> {fa ? 'روز تمرین در هفته' : 'training days a week'}</li>
            </ul>
            <Checkbox
              checked={accepted}
              description={fa
                ? 'سن، قد، وزن، هدف، غذاها و محدودیت‌های تمرینت در متن هست؛ نام و ایمیلت نیست. بعد از کپی، قوانین همان هوش مصنوعی درباره‌ی این متن اجرا می‌شود.'
                : 'The text has your age, height, weight, goal, food choices and training limits, but not your name or email. Once you copy it, your AI tool’s own privacy policy applies.'}
              label={fa ? 'می‌دانم این متن را خودم به یک ابزار بیرونی می‌دهم' : 'I understand I am sharing this text with an outside tool'}
              onChange={(event) => setAccepted(event.target.checked)}
            />
            <div className="build-plan-actions">
              <Button disabled={!accepted} onClick={() => void copy('prompt', data.prompt)}>
                {copied === 'prompt' ? <Check size={18} /> : <Clipboard size={18} />}{copied === 'prompt' ? (fa ? 'کپی شد' : 'Copied') : (fa ? 'کپی پرامپت' : 'Copy prompt')}
              </Button>
              <Button disabled={!accepted} onClick={() => download(data.prompt)} variant="secondary"><Download size={18} />{fa ? 'دانلود متن' : 'Download as text'}</Button>
            </div>
            {copyFailed ? <Notice tone="error">{fa ? 'مرورگر اجازه‌ی کپی نداد. از «دانلود متن» استفاده کن.' : 'The browser blocked copying. Use “Download as text” instead.'}</Notice> : null}
            <details className="build-plan-details">
              <summary>{fa ? 'دیدن متن پرامپت' : 'See the prompt'}</summary>
              <pre dir="ltr" tabIndex={0}>{data.prompt}</pre>
            </details>
          </Step>

          <Step locale={locale} number={2} title={fa ? 'به هوش مصنوعی‌ات بده' : 'Give it to your AI'}>
            <p>{fa
              ? 'یک گفتگوی تازه باز کن، متن را بچسبان و بفرست. اگر خواسته‌ی خاصی داری، همان‌جا زیر متن بنویس. جواب باید یک فایل به نام momentum-plan.json یا یک متن کامل باشد و ممکن است چند دقیقه طول بکشد.'
              : 'Open a new chat, paste the text and send it. Add any special wishes below it. The answer should be a file named momentum-plan.json, or one full block of text, and can take a few minutes.'}</p>
            <ul className="build-plan-assistants">
              {ASSISTANTS.map((assistant) => (
                <li key={assistant.name}><a className="orbit-button orbit-button--secondary" href={assistant.url} rel="noreferrer noopener" target="_blank">{assistant.name}<ExternalLink aria-hidden="true" size={15} /></a></li>
              ))}
            </ul>
            <p className="build-plan-hint">{fa ? 'هر هوش مصنوعی دیگری هم می‌شود. اگر حالت «فکر کردن» دارد، روشنش کن تا برنامه دقیق‌تر شود.' : 'Any other AI works too. If it has a “thinking” mode, turn it on for a better plan.'}</p>
          </Step>

          <Step locale={locale} number={3} title={fa ? 'فایل را این‌جا بگذار' : 'Bring the file back'}>
            <label className={`build-plan-file${sending ? ' is-busy' : ''}`}>
              <FileUp aria-hidden="true" size={24} />
              <strong>{fa ? 'انتخاب فایل برنامه' : 'Choose the plan file'}</strong>
              <span dir="auto">{fileName || data.file_name}</span>
              <input accept=".json,.txt,.md,application/json,text/plain" disabled={sending || !online} onChange={(event) => void readFile(event)} type="file" />
            </label>
            <Textarea
              dir="ltr"
              disabled={sending}
              label={fa ? 'یا کل جواب را این‌جا بچسبان' : 'Or paste the whole answer here'}
              onChange={(event) => { setAnswer(event.target.value); setFileName(''); clearResult() }}
              rows={4}
              value={fileName ? '' : answer}
            />
            <Button disabled={!answer.trim() || !online} loading={sending} onClick={() => void send()}><Sparkles size={18} />{sending ? (fa ? 'در حال ساخت برنامه…' : 'Building your plan…') : (fa ? 'ساخت برنامه در حساب من' : 'Build it in my account')}</Button>
            {error ? <Notice tone="error">{error}</Notice> : null}
            {problem ? (
              <div className="build-plan-problem">
                <Notice tone="warning">{problemText(problem, fa)}</Notice>
                {problem.repair_prompt ? (
                  <>
                    <Button onClick={() => void copy('repair', problem.repair_prompt!)} variant="secondary">
                      {copied === 'repair' ? <Check size={18} /> : <Clipboard size={18} />}{copied === 'repair' ? (fa ? 'کپی شد؛ در همان گفتگو بفرست' : 'Copied. Send it in the same chat') : (fa ? 'کپی پیام اصلاح' : 'Copy the fix message')}
                    </Button>
                    <details className="build-plan-details">
                      <summary>{fa ? 'دیدن پیام اصلاح' : 'See the fix message'}</summary>
                      <pre dir="ltr" tabIndex={0}>{problem.repair_prompt}</pre>
                    </details>
                  </>
                ) : problem.reason === 'outdated' ? (
                  <Button onClick={() => { clearResult(); setAnswer(''); setFileName(''); void promptQuery.refetch() }} variant="secondary">{fa ? 'گرفتن پرامپت تازه' : 'Get a fresh prompt'}</Button>
                ) : null}
              </div>
            ) : null}
          </Step>
        </ol>
      ) : null}
    </Page>
  )
}
