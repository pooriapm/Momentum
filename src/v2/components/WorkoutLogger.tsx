import { useQuery } from '@tanstack/react-query'
import { Check, Minus, Pencil, Play, Plus, TriangleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Button as GlassButton } from 'glisse'
import { resources, type AppLocale } from '../../platform/i18n/catalog'
import { toLatinDigits } from '../../lib/numbers/localized-number'
import {
  createPreviewWorkoutSession,
  exerciseHistoryKey,
  loadLastSets,
  mutateWorkoutSession,
  startWorkoutSession,
  type LastSets,
  type WorkoutMutation,
  type WorkoutSession,
} from '../data/workout'
import { localize, type WorkoutBlock, type WorkoutExerciseDetail } from '../data/types'
import { useExerciseLibrary } from '../data/use-exercise-library'
import { formatDose, formatNumber } from '../lib/format'
import { Input, Textarea } from '../ui/FormControls'
import { Button } from '../ui/primitives'
import { Notice } from '../ui/feedback'
import { Strokes } from '../ui/Strokes'
import type { Stroke } from '../ui/stroke-items'
import { ExerciseGuide } from './ExerciseGuide'
import { ExerciseList } from './ExerciseList'
import { ExerciseVideo } from './ExerciseVideo'
import { ModalShell } from './ModalShell'
import { useModalDismiss } from './use-modal-dismiss'
import { useWorkoutSession } from './use-workout-session'
import { applyPreviewMutation, currentExercise, exerciseIsSettled, loggedSetCount, openSet, plannedDose } from './workout-state'
import './stage.css'
import '../../styles/workout.css'

type LoggedExercise = WorkoutSession['exercises'][number]
type LoggedSet = LoggedExercise['sets'][number]
type Sheet = { kind: 'skip'; exerciseKey: string } | { kind: 'stop' } | { kind: 'pain' }

interface SetDraft { weight: string; reps: string }
interface Rest { exerciseKey: string; setNumber: number; endsAt: number }

const PERSIAN_DIGITS = '۰۱۲۳۴۵۶۷۸۹'
const WEIGHT_STEP = 2.5

/** Last time in the sample account, so its first set shows what a second session feels like. */
const PREVIEW_LAST: LastSets = {
  'goblet-squat': [{ weight: 12, reps: 8 }],
  'romanian-deadlift': [{ weight: 24, reps: 10 }],
  'split-squat': [{ weight: 8, reps: 8 }],
  'hip-thrust': [{ weight: 40, reps: 12 }],
}

function numberOrNull(value: string) {
  if (!value.trim()) return null
  const parsed = Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

function sanitize(value: string, decimal: boolean) {
  const latin = toLatinDigits(value).replace(/[٫,،]/g, '.').replace(decimal ? /[^0-9.]/g : /[^0-9]/g, '')
  const [whole = '', ...rest] = latin.split('.')
  return rest.length ? `${whole.slice(0, 4)}.${rest.join('').slice(0, 2)}` : whole.slice(0, 4)
}

function inDigitsOf(locale: AppLocale, value: string) {
  return locale === 'fa' ? value.replace(/\d/g, (digit) => PERSIAN_DIGITS[Number(digit)]!).replace('.', '٫') : value
}

function clock(seconds: number, locale: AppLocale) {
  const two = (value: number, digits: number) => formatNumber(value, locale, { minimumIntegerDigits: digits, useGrouping: false })
  return `${two(Math.floor(seconds / 60), 1)}:${two(seconds % 60, 2)}`
}

function setText(set: { weight: number | null; reps: number | null }, locale: AppLocale) {
  const fa = locale === 'fa'
  const weight = set.weight == null ? '' : `${formatNumber(set.weight, locale)} ${fa ? 'کیلو' : 'kg'}`
  const reps = set.reps == null ? '' : `${formatNumber(set.reps, locale)} ${fa ? 'تکرار' : 'reps'}`
  return [weight, reps].filter(Boolean).join(fa ? '، ' : ', ')
}

/** Keeps the phone's screen on while training, where the browser allows it. */
function useAwakeScreen(active: boolean) {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return
    let lock: WakeLockSentinel | null = null
    let ended = false
    const request = () => {
      if (document.visibilityState !== 'visible') return
      navigator.wakeLock.request('screen')
        .then((value) => { if (ended) void value.release(); else lock = value })
        .catch(() => undefined)
    }
    request()
    document.addEventListener('visibilitychange', request)
    return () => {
      ended = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release().catch(() => undefined)
    }
  }, [active])
}

/** The next or running session: one exercise and one set at a time, then the rest that follows it. */
export function WorkoutLogger({ workout, localDate, locale, preview, enabled, onFinished }: {
  workout: WorkoutBlock
  localDate: string
  locale: AppLocale
  preview: boolean
  enabled: boolean
  onFinished?: () => void
}) {
  const fa = locale === 'fa'
  const { session, known, failed, retry, store } = useWorkoutSession({ workout, localDate, preview })
  const last = useQuery({
    queryKey: ['workout-last-sets', localDate],
    queryFn: () => loadLastSets(localDate),
    enabled: !preview && enabled,
    staleTime: Infinity,
  })
  const lastSets = preview ? PREVIEW_LAST : last.data
  const [drafts, setDrafts] = useState<Record<string, SetDraft>>({})
  const [chosenKey, setChosenKey] = useState('')
  const [rest, setRest] = useState<Rest | null>(null)
  const [guideOpen, setGuideOpen] = useState(false)
  const [notes, setNotes] = useState<string | null>(null)
  const [sheet, setSheet] = useState<Sheet | null>(null)
  const [painCaution, setPainCaution] = useState(false)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const attempts = useRef<Record<string, { signature: string; idempotencyKey: string }>>({})
  const running = session?.status === 'in_progress'
  useAwakeScreen(running)

  async function begin() {
    if (!enabled || busy) return
    setBusy('start'); setError('')
    try {
      await store(preview ? createPreviewWorkoutSession(workout, localDate) : await startWorkoutSession(localDate, workout.id))
    } catch {
      setError(fa ? 'تمرین شروع نشد. دوباره امتحان کن' : 'The workout did not start. Try again')
    } finally { setBusy('') }
  }

  /** Runs the changes in order and keeps what was saved, even when a later one fails. */
  async function run(key: string, mutations: WorkoutMutation[]) {
    if (!session || !enabled || busy) return false
    setBusy(key); setError('')
    let current = session
    try {
      for (const mutation of mutations) {
        const signature = JSON.stringify(mutation)
        const attemptKey = `${key}:${mutation.action}`
        const earlier = attempts.current[attemptKey]
        const idempotencyKey = earlier?.signature === signature ? earlier.idempotencyKey : crypto.randomUUID()
        attempts.current[attemptKey] = { signature, idempotencyKey }
        current = preview ? applyPreviewMutation(current, mutation) : await mutateWorkoutSession(current.id, mutation, idempotencyKey)
        await store(current)
        delete attempts.current[attemptKey]
      }
      return true
    } catch {
      setError(fa ? 'ذخیره نشد. عددها سر جایشان هستند، دوباره بزن' : 'Not saved. Your numbers are still here, try again')
      return false
    } finally { setBusy('') }
  }

  if (!session) {
    return (
      <WorkoutIntro
        busy={busy === 'start'}
        enabled={enabled && known}
        error={error || (failed ? (fa ? 'وضعیت تمرین نرسید' : 'The workout status did not load') : '')}
        locale={locale}
        onRetry={failed ? retry : undefined}
        onStart={() => void begin()}
        workout={workout}
      />
    )
  }

  const plannedOf = (exercise: LoggedExercise) => workout.exerciseDetails.find((item) => item.key === exercise.exercise_key)
  const nameOf = (exercise: LoggedExercise) => exercise.substitute_name ?? localize(plannedOf(exercise)?.name ?? { fa: exercise.planned_name, en: exercise.planned_name }, locale)

  if (session.status === 'completed' || session.status === 'stopped') {
    return <WorkoutSummary locale={locale} nameOf={nameOf} session={session} />
  }

  if (session.status === 'paused') {
    return (
      <section className="train-pause">
        <h2>{fa ? 'تمرین را نگه داشته‌ای' : 'Your workout is on hold'}</h2>
        <p>{fa ? 'هر چه ثبت کرده‌ای سر جایش است' : 'Everything you logged is kept'}</p>
        <Button disabled={!enabled} loading={busy === 'resume'} onClick={() => void run('resume', [{ action: 'resume' }])}><Play size={18} />{fa ? 'ادامه‌ی تمرین' : 'Resume'}</Button>
        {error ? <Notice tone="error">{error}</Notice> : null}
      </section>
    )
  }

  const upNext = currentExercise(session)
  const exercise = session.exercises.find((item) => item.exercise_key === chosenKey) ?? upNext
  const loggedSets = loggedSetCount(session)

  function historyOf(item: LoggedExercise) {
    if (!lastSets || item.substitute_name) return undefined
    return lastSets[preview ? item.exercise_key : exerciseHistoryKey(item)]
  }

  /** What the set starts with: what was typed, then this session's last set, then last time, then the plan. */
  function draftFor(item: LoggedExercise, set: LoggedSet): SetDraft {
    const typed = drafts[`${item.exercise_key}:${set.set_number}`]
    if (typed) return typed
    const before = item.sets.filter((other) => other.status === 'completed' && other.set_number < set.set_number).at(-1)
    const history = historyOf(item)
    const then = history?.[set.set_number - 1] ?? history?.at(-1)
    const dose = plannedDose(plannedOf(item)?.reps ?? item.planned_reps)
    return {
      weight: (set.weight_kg ?? before?.weight_kg ?? then?.weight ?? '').toString(),
      reps: (set.reps ?? (dose.kind === 'reps' ? dose.reps : '')).toString(),
    }
  }

  async function logSet(item: LoggedExercise, set: LoggedSet, draft: SetDraft) {
    const lastOne = item.sets.filter((other) => other.status === 'planned').length === 1
    const saved = await run(`log-${set.id}`, [
      {
        action: 'update_set', exerciseKey: item.exercise_key, setNumber: set.set_number,
        values: { completed: true, weight_kg: numberOrNull(draft.weight), reps: numberOrNull(draft.reps), rpe: set.rpe, rest_seconds: item.planned_rest_seconds },
      },
      ...(lastOne ? [{ action: 'complete_exercise' as const, exerciseKey: item.exercise_key }] : []),
    ])
    if (!saved) return
    setChosenKey('')
    setGuideOpen(false)
    const lastOfAll = lastOne && session!.exercises.every((other) => other.id === item.id || exerciseIsSettled(other))
    if (item.planned_rest_seconds > 0 && !lastOfAll) {
      setRest({ exerciseKey: item.exercise_key, setNumber: set.set_number, endsAt: Date.now() + item.planned_rest_seconds * 1000 })
    }
  }

  function rate(value: number) {
    const item = session!.exercises.find((other) => other.exercise_key === rest?.exerciseKey)
    const set = item?.sets.find((other) => other.set_number === rest?.setNumber)
    if (!item || !set) return
    void run(`rate-${set.id}`, [{
      action: 'update_set', exerciseKey: item.exercise_key, setNumber: set.set_number,
      values: { completed: true, weight_kg: set.weight_kg, reps: set.reps, rpe: value, rest_seconds: set.rest_seconds },
    }])
  }

  async function finish() {
    const text = (notes ?? session!.notes ?? '').trim()
    const saved = await run('finish', [
      ...(text !== (session!.notes ?? '') ? [{ action: 'session_notes' as const, values: { notes: text } }] : []),
      { action: 'finish' },
    ])
    if (saved) onFinished?.()
  }

  const rested = rest ? session.exercises.find((item) => item.exercise_key === rest.exerciseKey) : undefined
  const ratedSet = rested?.sets.find((set) => set.set_number === rest?.setNumber)

  return (
    <fieldset aria-label={fa ? 'ثبت تمرین' : 'Workout logging'} className="train" disabled={!enabled || Boolean(busy)}>
      <ExerciseSteps
        currentKey={exercise?.exercise_key ?? ''}
        locale={locale}
        nameOf={nameOf}
        onChoose={(key) => { setChosenKey(key); setRest(null); setGuideOpen(false) }}
        session={session}
      />

      {painCaution ? (
        <Notice tone="warning">
          <TriangleAlert size={18} />
          <span>{fa ? 'درد ثبت شد. سبک‌تر ادامه بده یا همین‌جا تمامش کن. Momentum تشخیص پزشکی نمی‌دهد' : 'Pain is logged. Go lighter or end here. Momentum does not diagnose'}</span>
          <Button onClick={() => setPainCaution(false)} variant="secondary">{fa ? 'سبک‌تر ادامه می‌دهم' : 'Continue lighter'}</Button>
          <Button onClick={() => void run('stop', [{ action: 'stop', values: { reason: 'pain_caution' } }])} variant="danger">{fa ? 'پایان تمرین' : 'End workout'}</Button>
        </Notice>
      ) : null}

      {exercise ? (
        <div className="train__work">
          <ExerciseScene locale={locale} name={nameOf(exercise)} planned={plannedOf(exercise)} exercise={exercise} />
          <div className="train__panel">
            {rest && ratedSet ? (
              <RestPanel
                endsAt={rest.endsAt}
                key={`${rest.exerciseKey}:${rest.setNumber}`}
                locale={locale}
                next={rest.exerciseKey === exercise.exercise_key ? '' : nameOf(exercise)}
                onDone={() => setRest(null)}
                onLonger={() => setRest({ ...rest, endsAt: Math.max(rest.endsAt, Date.now()) + 30_000 })}
                onRate={rate}
                rated={ratedSet.rpe}
              />
            ) : (
              <SetPanel
                busy={busy}
                draft={(set) => draftFor(exercise, set)}
                exercise={exercise}
                history={historyOf(exercise)?.[0]}
                locale={locale}
                onComplete={() => void run(`complete-${exercise.id}`, [{ action: 'complete_exercise', exerciseKey: exercise.exercise_key }]).then((saved) => { if (saved) setChosenKey('') })}
                onDraft={(set, draft) => setDrafts((current) => ({ ...current, [`${exercise.exercise_key}:${set.set_number}`]: draft }))}
                onLog={(set) => void logSet(exercise, set, draftFor(exercise, set))}
                onNext={() => setChosenKey('')}
                timed={plannedDose(plannedOf(exercise)?.reps ?? exercise.planned_reps).kind === 'time'}
              />
            )}
            <LoggedSets
              exercise={exercise}
              locale={locale}
              onReopen={(set) => {
                setChosenKey(exercise.exercise_key)
                setRest(null)
                setDrafts((current) => ({ ...current, [`${exercise.exercise_key}:${set.set_number}`]: { weight: set.weight_kg?.toString() ?? '', reps: set.reps?.toString() ?? '' } }))
                void run(`reopen-${set.id}`, [{
                  action: 'update_set', exerciseKey: exercise.exercise_key, setNumber: set.set_number,
                  values: { completed: false, weight_kg: set.weight_kg, reps: set.reps, rpe: set.rpe, rest_seconds: set.rest_seconds },
                }])
              }}
            />
            <div className="train__more">
              {plannedOf(exercise) ? <button aria-expanded={guideOpen} className="text-button" onClick={() => setGuideOpen((open) => !open)} type="button">{fa ? 'آموزش حرکت' : 'How to do it'}</button> : null}
              {!exerciseIsSettled(exercise) ? (
                <>
                  <SwapButton exercise={exercise} locale={locale} onSwap={(values) => void run(`swap-${exercise.id}`, [{ action: 'substitute_exercise', exerciseKey: exercise.exercise_key, values }])} planned={plannedOf(exercise)} preview={preview} />
                  <button className="text-button" onClick={() => setSheet({ kind: 'skip', exerciseKey: exercise.exercise_key })} type="button">{fa ? 'رد کردن این حرکت' : 'Skip this exercise'}</button>
                </>
              ) : null}
            </div>
            {guideOpen && plannedOf(exercise) ? <ExerciseGuide exercise={plannedOf(exercise)!} hideVideo locale={locale} /> : null}
          </div>
        </div>
      ) : (
        <section className="train-finish">
          <h2>{fa ? 'همه‌ی حرکت‌ها تمام شد' : 'Every exercise is done'}</h2>
          <p>{fa ? `${formatNumber(loggedSets, locale)} ست ثبت کردی` : `${loggedSets} sets logged`}</p>
          <Textarea
            label={fa ? 'یادداشت برای دفعه‌ی بعد (اختیاری)' : 'A note for next time (optional)'}
            maxLength={2000}
            onChange={(event) => setNotes(event.target.value)}
            rows={3}
            value={notes ?? session.notes ?? ''}
          />
          <Button loading={busy === 'finish'} onClick={() => void finish()}><Check size={18} />{fa ? 'پایان تمرین' : 'Finish workout'}</Button>
        </section>
      )}

      {error ? <Notice tone="error">{error}</Notice> : null}

      <footer className="train__end">
        <button className="text-button" onClick={() => setSheet({ kind: 'pain' })} type="button">{fa ? 'درد دارم' : 'Something hurts'}</button>
        {exercise ? <button className="text-button" onClick={() => setSheet({ kind: 'stop' })} type="button">{fa ? 'زودتر تمام می‌کنم' : 'End early'}</button> : null}
      </footer>

      {sheet?.kind === 'pain' ? (
        <PainSheet
          disabled={!enabled || Boolean(busy)}
          locale={locale}
          onClose={() => setSheet(null)}
          onConfirm={(area, severity) => {
            setSheet(null)
            void run('pain', [{ action: 'report_pain', values: { area, severity } }]).then((saved) => { if (saved && severity < 4) setPainCaution(true) })
          }}
        />
      ) : sheet ? (
        <ReasonSheet
          disabled={!enabled || Boolean(busy)}
          kind={sheet.kind}
          locale={locale}
          onClose={() => setSheet(null)}
          onConfirm={(reason) => {
            setSheet(null)
            if (sheet.kind === 'skip') {
              setRest(null)
              setChosenKey('')
              void run(`skip-${sheet.exerciseKey}`, [{ action: 'skip_exercise', exerciseKey: sheet.exerciseKey, values: { reason } }])
            } else void run('stop', [{ action: 'stop', values: { reason } }])
          }}
        />
      ) : null}
    </fieldset>
  )
}

/** Before the first set: what to bring, how to warm up and what is coming. */
function WorkoutIntro({ workout, locale, enabled, busy, error, onStart, onRetry }: {
  workout: WorkoutBlock
  locale: AppLocale
  enabled: boolean
  busy: boolean
  error: string
  onStart: () => void
  onRetry?: () => void
}) {
  const fa = locale === 'fa'
  const list = (items: WorkoutBlock['equipment']) => items?.map((item) => localize(item, locale)).join(fa ? '، ' : ', ')
  return (
    <section className="train-intro">
      <dl>
        {workout.equipment?.length ? <div><dt>{fa ? 'وسیله' : 'Bring'}</dt><dd>{list(workout.equipment)}</dd></div> : null}
        {workout.warmup?.length ? <div><dt>{fa ? 'گرم کردن' : 'Warm up'}</dt><dd>{list(workout.warmup)}</dd></div> : null}
      </dl>
      <div className="train-intro__start">
        <Button disabled={!enabled} loading={busy} onClick={onStart}><Play size={18} />{fa ? 'شروع تمرین' : 'Start workout'}</Button>
        {error ? <Notice tone="error">{error}{onRetry ? <> <button className="text-button" onClick={onRetry} type="button">{fa ? 'تلاش دوباره' : 'Try again'}</button></> : null}</Notice> : null}
      </div>
      <ExerciseList exercises={workout.exerciseDetails} locale={locale} />
      {workout.cooldown?.length ? <p className="train-intro__after">{fa ? 'سرد کردن: ' : 'Cool down: '}{list(workout.cooldown)}</p> : null}
    </section>
  )
}

/** The session on one line: a group of strokes per exercise, one stroke per set. */
function ExerciseSteps({ session, currentKey, locale, nameOf, onChoose }: {
  session: WorkoutSession
  currentKey: string
  locale: AppLocale
  nameOf: (exercise: LoggedExercise) => string
  onChoose: (key: string) => void
}) {
  const fa = locale === 'fa'
  return (
    <ol aria-label={fa ? 'حرکت‌های امروز' : 'Today’s exercises'} className="train-steps">
      {session.exercises.map((exercise) => {
        const now = exercise.exercise_key === currentKey
        const next = openSet(exercise)
        const items: Stroke[] = exercise.sets.map((set) => ({ state: set.status === 'completed' ? 'done' : now && set.id === next?.id ? 'now' : 'next', tall: true }))
        const done = exercise.sets.filter((set) => set.status === 'completed').length
        const state = exercise.status === 'skipped'
          ? (fa ? 'رد شد' : 'skipped')
          : (fa ? `${formatNumber(done, locale)} از ${formatNumber(exercise.sets.length, locale)} ست` : `${done} of ${exercise.sets.length} sets`)
        return (
          <li key={exercise.id}>
            <button
              aria-current={now ? 'step' : undefined}
              aria-label={fa ? `${nameOf(exercise)}، ${state}` : `${nameOf(exercise)}, ${state}`}
              className={exercise.status === 'skipped' ? 'is-skipped' : undefined}
              onClick={() => onChoose(exercise.exercise_key)}
              type="button"
            >
              <Strokes items={items} />
            </button>
          </li>
        )
      })}
    </ol>
  )
}

function ExerciseScene({ exercise, planned, name, locale }: { exercise: LoggedExercise; planned?: WorkoutExerciseDetail; name: string; locale: AppLocale }) {
  const fa = locale === 'fa'
  const library = useExerciseLibrary()
  const match = exercise.substitute_name
    ? library.data?.find(exercise.substitute_exercise_id, [exercise.substitute_name, planned?.substitution?.fa ?? '', planned?.substitution?.en ?? ''].filter(Boolean))
    : library.data?.find(exercise.exercise_id, [planned?.name.fa ?? '', planned?.name.en ?? '', exercise.planned_name].filter(Boolean))
  const words = (
    <>
      <h2>{name}</h2>
      <p><bdi>{formatDose({ sets: exercise.planned_sets, reps: planned?.reps ?? exercise.planned_reps, rest: exercise.planned_rest_seconds }, locale)}</bdi></p>
    </>
  )
  // An exercise the library does not know has no film; its name stands on its own.
  return (
    <div className="train-scene">
      {library.data && !match ? null : (
        <div className="stage train-scene__stage">
          <div className="stage__scene">
            {match ? <ExerciseVideo className="stage__video" exerciseId={match.id} key={match.id} label={fa ? `نمایش حرکت ${name}` : `${name} demonstration`} /> : null}
          </div>
        </div>
      )}
      {words}
    </div>
  )
}

function SetPanel({ exercise, draft, timed, history, locale, busy, onDraft, onLog, onNext, onComplete }: {
  exercise: LoggedExercise
  draft: (set: LoggedSet) => SetDraft
  timed: boolean
  history?: { weight: number | null; reps: number | null }
  locale: AppLocale
  busy: string
  onDraft: (set: LoggedSet, draft: SetDraft) => void
  onLog: (set: LoggedSet) => void
  onNext: () => void
  onComplete: () => void
}) {
  const fa = locale === 'fa'
  const set = openSet(exercise)
  const [weightShown, setWeightShown] = useState(false)
  if (exerciseIsSettled(exercise) || !set) {
    return (
      <div className="train-set train-set--done">
        <h3>{exercise.status === 'skipped' ? (fa ? 'این حرکت را رد کردی' : 'You skipped this exercise') : (fa ? 'همه‌ی ست‌ها ثبت شد' : 'All sets logged')}</h3>
        <Button loading={busy === `complete-${exercise.id}`} onClick={exerciseIsSettled(exercise) ? onNext : onComplete}>{fa ? 'برو حرکت بعد' : 'Next exercise'}</Button>
      </div>
    )
  }
  const values = draft(set)
  const some = exercise.sets.some((other) => other.status === 'completed')
  const then = history ? setText(history, locale) : ''
  const showWeight = !timed || weightShown || Boolean(values.weight)
  return (
    <div className="train-set">
      <h3>{fa ? `ست ${formatNumber(set.set_number, locale)} از ${formatNumber(exercise.sets.length, locale)}` : `Set ${set.set_number} of ${exercise.sets.length}`}</h3>
      {then ? <p className="train-set__last">{fa ? `دفعه‌ی قبل ${then}` : `Last time ${then}`}</p> : null}
      <div className="train-set__fields">
        {showWeight ? <AmountField decimal label={fa ? 'وزنه (کیلو)' : 'Weight (kg)'} less={fa ? 'وزنه‌ی کمتر' : 'Less weight'} locale={locale} max={1000} more={fa ? 'وزنه‌ی بیشتر' : 'More weight'} onChange={(weight) => onDraft(set, { ...values, weight })} step={WEIGHT_STEP} value={values.weight} /> : null}
        {!timed ? <AmountField label={fa ? 'تکرار' : 'Reps'} less={fa ? 'تکرار کمتر' : 'Fewer reps'} locale={locale} max={1000} more={fa ? 'تکرار بیشتر' : 'More reps'} onChange={(reps) => onDraft(set, { ...values, reps })} step={1} value={values.reps} /> : null}
      </div>
      <Button block className="train-set__log" loading={busy === `log-${set.id}`} onClick={() => onLog(set)}><Check size={18} />{fa ? 'ثبت ست' : 'Log set'}</Button>
      {!showWeight || some ? (
        <div className="train__more">
          {!showWeight ? <button className="text-button" onClick={() => setWeightShown(true)} type="button">{fa ? 'با وزنه انجام می‌دهم' : 'Add weight'}</button> : null}
          {some ? <button className="text-button" onClick={onComplete} type="button">{fa ? 'همین چند ست کافی است' : 'That’s enough sets'}</button> : null}
        </div>
      ) : null}
    </div>
  )
}

/** A big number to nudge with the thumb, or to type. */
function AmountField({ label, value, step, max, decimal = false, less, more, locale, onChange }: {
  label: string
  value: string
  step: number
  max: number
  decimal?: boolean
  less: string
  more: string
  locale: AppLocale
  onChange: (value: string) => void
}) {
  const id = useId()
  const amount = Number(value) || 0
  const nudge = (by: number) => onChange(String(Math.min(max, Math.max(0, Math.round((amount + by) * 100) / 100))))
  return (
    <div className="train-amount">
      <label htmlFor={id}>{label}</label>
      <div>
        <GlassButton aria-label={less} disabled={amount <= 0} icon={<Minus />} onClick={() => nudge(-step)} size="lg" type="button" />
        <input
          autoComplete="off"
          dir="ltr"
          id={id}
          inputMode={decimal ? 'decimal' : 'numeric'}
          onChange={(event) => onChange(sanitize(event.target.value, decimal))}
          onFocus={(event) => event.target.select()}
          placeholder="–"
          type="text"
          value={inDigitsOf(locale, value)}
        />
        <GlassButton aria-label={more} disabled={amount >= max} icon={<Plus />} onClick={() => nudge(step)} size="lg" type="button" />
      </div>
    </div>
  )
}

const EFFORTS = [
  { value: 6, fa: 'راحت بود', en: 'Easy' },
  { value: 8, fa: 'اندازه بود', en: 'Just right' },
  { value: 9.5, fa: 'سنگین بود', en: 'Too heavy' },
] as const

function RestPanel({ endsAt, next, rated, locale, onDone, onLonger, onRate }: {
  endsAt: number
  /** Named when another exercise follows. */
  next: string
  rated: number | null
  locale: AppLocale
  onDone: () => void
  onLonger: () => void
  onRate: (value: number) => void
}) {
  const fa = locale === 'fa'
  const [now, setNow] = useState(() => Date.now())
  const left = Math.max(0, Math.ceil((endsAt - now) / 1000))
  const over = left === 0
  useEffect(() => {
    if (over) { navigator.vibrate?.([160, 80, 160]); return }
    const timer = window.setInterval(() => setNow(Date.now()), 250)
    return () => window.clearInterval(timer)
  }, [over])
  return (
    <div className="train-rest">
      <h3>{over ? (fa ? 'وقت ست بعد است' : 'Time for the next set') : (fa ? 'استراحت' : 'Rest')}</h3>
      <p aria-hidden={over || undefined} className="train-rest__clock" role="timer"><bdi dir="ltr">{clock(left, locale)}</bdi></p>
      {next ? <p>{fa ? `بعدی ${next}` : `Next, ${next}`}</p> : null}
      <div className="train-rest__actions">
        <Button onClick={onDone} variant={over ? 'primary' : 'secondary'}>{next ? (fa ? 'برو حرکت بعد' : 'Next exercise') : (fa ? 'برو ست بعد' : 'Next set')}</Button>
        {!over ? <Button onClick={() => { setNow(Date.now()); onLonger() }} variant="ghost">{fa ? `${formatNumber(30, locale)} ثانیه بیشتر` : '30 more seconds'}</Button> : null}
      </div>
      <ChoiceRow
        items={EFFORTS.map((effort) => ({ value: String(effort.value), label: effort[locale] }))}
        label={fa ? 'ست قبلی چطور بود؟' : 'How was that set?'}
        onChange={(value) => onRate(Number(value))}
        value={rated == null ? '' : String(rated)}
      />
    </div>
  )
}

function ChoiceRow({ label, items, value, onChange }: { label: string; items: Array<{ value: string; label: string }>; value: string; onChange: (value: string) => void }) {
  const id = useId()
  return (
    <div aria-labelledby={id} className="train-choice" role="group">
      <p id={id}>{label}</p>
      <div>
        {items.map((item) => (
          <button aria-pressed={item.value === value} className="choice-chip" key={item.value} onClick={() => onChange(item.value)} type="button">{item.label}</button>
        ))}
      </div>
    </div>
  )
}

function LoggedSets({ exercise, locale, onReopen }: { exercise: LoggedExercise; locale: AppLocale; onReopen: (set: LoggedSet) => void }) {
  const fa = locale === 'fa'
  const done = exercise.sets.filter((set) => set.status === 'completed')
  if (!done.length) return null
  return (
    <ul className="train-logged">
      {done.map((set) => {
        const name = fa ? `ست ${formatNumber(set.set_number, locale)}` : `Set ${set.set_number}`
        return (
          <li key={set.id}>
            <span>{name}</span>
            <strong>{setText({ weight: set.weight_kg, reps: set.reps }, locale) || (fa ? 'انجام شد' : 'Done')}</strong>
            <GlassButton aria-label={fa ? `اصلاح ${name}` : `Edit ${name.toLowerCase()}`} icon={<Pencil />} onClick={() => onReopen(set)} size="md" type="button" />
          </li>
        )
      })}
    </ul>
  )
}

function SwapButton({ exercise, planned, preview, locale, onSwap }: {
  exercise: LoggedExercise
  planned?: WorkoutExerciseDetail
  preview: boolean
  locale: AppLocale
  onSwap: (values: { exercise_id?: string; name: string }) => void
}) {
  const other = planned?.substitution
  if (!other || exercise.substitute_name || (!preview && !planned.substitutionExerciseId)) return null
  const name = localize(other, locale)
  return (
    <button className="text-button" onClick={() => onSwap({ exercise_id: planned.substitutionExerciseId ?? undefined, name })} type="button">
      {locale === 'fa' ? `به‌جایش ${name}` : `Swap for ${name.toLowerCase()}`}
    </button>
  )
}

function WorkoutSummary({ session, locale, nameOf }: { session: WorkoutSession; locale: AppLocale; nameOf: (exercise: LoggedExercise) => string }) {
  const fa = locale === 'fa'
  const stopped = session.status === 'stopped'
  const minutes = session.ended_at ? Math.round((Date.parse(session.ended_at) - Date.parse(session.started_at)) / 60_000) : 0
  const sets = loggedSetCount(session)
  const pain = session.stop_reason === 'pain_reported' || session.stop_reason === 'pain_caution'
  return (
    <section className="train-summary">
      <h2>{stopped ? (fa ? 'تمرین را زودتر تمام کردی' : 'You ended the workout early') : (fa ? 'تمرین تمام شد' : 'Workout completed')}</h2>
      <p>
        {fa ? `${formatNumber(sets, locale)} ست ثبت شد` : `${sets} sets logged`}
        {minutes > 0 && minutes < 300 ? (fa ? ` در ${formatNumber(minutes, locale)} دقیقه` : ` in ${minutes} minutes`) : ''}
      </p>
      {pain ? <Notice live={false} tone="warning"><TriangleAlert size={18} /><span>{fa ? 'به بدنت استراحت بده. اگر درد ماند یا بدتر شد، با یک متخصص حرف بزن' : 'Give your body a rest. If the pain stays or gets worse, talk to a professional'}</span></Notice> : null}
      <ul>
        {session.exercises.map((exercise) => {
          const done = exercise.sets.filter((set) => set.status === 'completed')
          const best = done.reduce<LoggedSet | null>((top, set) => (!top || (set.weight_kg ?? 0) > (top.weight_kg ?? 0) ? set : top), null)
          return (
            <li key={exercise.id}>
              <Strokes items={exercise.sets.map((set) => ({ state: set.status === 'completed' ? 'done' : 'next', tall: true }))} size="sm" />
              <span>{nameOf(exercise)}</span>
              <small>{best ? setText({ weight: best.weight_kg, reps: best.reps }, locale) || (fa ? 'انجام شد' : 'Done') : (fa ? 'انجام نشد' : 'Not done')}</small>
            </li>
          )
        })}
      </ul>
      {session.notes ? <p className="train-summary__note">{session.notes}</p> : null}
    </section>
  )
}

function SheetFrame({ title, locale, onDismiss, children }: { title: string; locale: AppLocale; onDismiss: () => void; children: (close: () => void) => ReactNode }) {
  const { modalRef, onClose } = useModalDismiss(onDismiss)
  const titleId = useId()
  return (
    <ModalShell className="train-sheet" labelId={titleId} material="content" onClose={onDismiss} ref={modalRef}>
      <header>
        <h2 id={titleId}>{title}</h2>
        <button aria-label={resources[locale].translation.common.close} onClick={onClose} type="button"><X size={20} /></button>
      </header>
      {children(onClose)}
    </ModalShell>
  )
}

const REASONS = {
  skip: { fa: ['وسیله‌اش آزاد نبود', 'وقتم کم است', 'برایم راحت نیست'], en: ['Equipment was taken', 'Short on time', 'It feels uncomfortable'] },
  stop: { fa: ['وقتم تمام شد', 'خسته‌ام', 'حالم خوب نیست'], en: ['Out of time', 'Too tired', 'Not feeling well'] },
} as const

/** One tap for the usual reasons; typing is only for the rest. */
function ReasonSheet({ kind, locale, disabled, onClose, onConfirm }: { kind: 'skip' | 'stop'; locale: AppLocale; disabled: boolean; onClose: () => void; onConfirm: (reason: string) => void }) {
  const fa = locale === 'fa'
  const [text, setText] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && text.trim()) onConfirm(text.trim())
  }
  return (
    <SheetFrame locale={locale} onDismiss={onClose} title={kind === 'skip' ? (fa ? 'چرا این حرکت را رد می‌کنی؟' : 'Why skip this exercise?') : (fa ? 'چرا زودتر تمام می‌کنی؟' : 'Why end early?')}>
      {() => (
        <>
          <div className="train-sheet__choices">
            {REASONS[kind][locale].map((reason) => <Button block disabled={disabled} key={reason} onClick={() => onConfirm(reason)} variant="secondary">{reason}</Button>)}
          </div>
          <form onSubmit={submit}>
            <Input disabled={disabled} label={fa ? 'دلیل دیگر' : 'Another reason'} maxLength={240} onChange={(event) => setText(event.target.value)} value={text} />
            {text.trim() ? <Button disabled={disabled} type="submit">{kind === 'skip' ? (fa ? 'رد کردن حرکت' : 'Skip exercise') : (fa ? 'پایان تمرین' : 'End workout')}</Button> : null}
          </form>
        </>
      )}
    </SheetFrame>
  )
}

const PAIN_AREAS = { fa: ['زانو', 'کمر', 'شانه', 'مچ', 'گردن'], en: ['Knee', 'Lower back', 'Shoulder', 'Wrist', 'Neck'] } as const
const PAIN_LEVELS = [
  { value: 1, fa: 'خیلی کم', en: 'Very mild' },
  { value: 2, fa: 'کم', en: 'Mild' },
  { value: 3, fa: 'متوسط', en: 'Moderate' },
  { value: 4, fa: 'شدید', en: 'Severe' },
  { value: 5, fa: 'خیلی شدید', en: 'Very severe' },
] as const

function PainSheet({ locale, disabled, onClose, onConfirm }: { locale: AppLocale; disabled: boolean; onClose: () => void; onConfirm: (area: string, severity: number) => void }) {
  const fa = locale === 'fa'
  const [area, setArea] = useState('')
  const [severity, setSeverity] = useState('')
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!disabled && area.trim() && severity) onConfirm(area.trim(), Number(severity))
  }
  return (
    <SheetFrame locale={locale} onDismiss={onClose} title={fa ? 'کجا درد می‌کند؟' : 'Where does it hurt?'}>
      {() => (
        <form onSubmit={submit}>
          <ChoiceRow items={PAIN_AREAS[locale].map((item) => ({ value: item, label: item }))} label={fa ? 'محل درد' : 'Area'} onChange={setArea} value={area} />
          <Input label={fa ? 'جای دیگر' : 'Somewhere else'} maxLength={160} onChange={(event) => setArea(event.target.value)} value={(PAIN_AREAS[locale] as readonly string[]).includes(area) ? '' : area} />
          <ChoiceRow items={PAIN_LEVELS.map((level) => ({ value: String(level.value), label: level[locale] }))} label={fa ? 'شدت' : 'How strong'} onChange={setSeverity} value={severity} />
          <p>{fa ? 'با درد شدید، تمرین همان لحظه تمام می‌شود' : 'With severe pain the workout ends right away'}</p>
          <Button disabled={disabled || !area.trim() || !severity} type="submit" variant={Number(severity) >= 4 ? 'danger' : 'primary'}>{fa ? 'ثبت درد' : 'Log pain'}</Button>
        </form>
      )}
    </SheetFrame>
  )
}
