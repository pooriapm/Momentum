import { useQuery, useQueryClient } from '@tanstack/react-query'
import { AlertOctagon, ArrowRight, ChevronLeft } from 'lucide-react'
import { useEffect, useMemo, useRef, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useLocation } from 'wouter'
import type { AppLocale } from '../../../platform/i18n/catalog'
import { useAuth } from '../../../platform/auth/auth-context'
import { sanitizeLocalizedNumberInput, showNumberInput } from '../../../lib/numbers/localized-number'
import { localizedPath } from '../../router/route-utils'
import { eventContext, trackProductEvent } from '../../analytics/events'
import { postOnboardingPath, reviewInventoryIds } from '../../entitlement'
import { ChoiceField, MultiChoiceField } from '../../ui/ChoiceField'
import { Checkbox, Input, NumberStepper, Textarea } from '../../ui/FormControls'
import { APP_CONFIG } from '../../../config/app'
import { CountryCombobox } from '../../ui/CountryCombobox'
import { LocalizedDatePicker } from '../../ui/LocalizedDatePicker'
import { formatLocalizedDate } from '../../ui/localized-date'
import { LocalizedTimePicker } from '../../ui/LocalizedTimePicker'
import { BrandLockup } from '../../ui/OrbitMark'
import './onboarding.css'
import { Button, PageSkeleton } from '../../ui/primitives'
import { Strokes } from '../../ui/Strokes'
import {
  loadOnboardingDraft,
  completeOnboarding,
  discardBodyReport,
  saveOnboardingDraft,
  saveOnboardingBodyMeasurements,
} from '../../onboarding/repository'
import {
  isFieldRequired,
  isFieldVisible,
  onboardingDefaultValues,
  onboardingOptionLabelKey,
  onboardingSections,
  selectedValues,
  type OnboardingField,
  type OnboardingStepKey,
  UNMAPPED_ALLERGEN,
  validateSection,
  weekdayOptionsForLocale,
} from '../../onboarding/schema'
import {
  canVisitStep,
  earliestIncompleteStep,
  generationBlockedReason,
  healthScreeningOutcome,
  isHealthCollectingStopped,
  nextOnboardingStep,
  onboardingProgressPercent,
  prepareCompletionValues,
  previousOnboardingStep,
} from '../../onboarding/onboarding-state'
import { countryName } from '../../onboarding/countries'
import { formatNumber } from '../../lib/format'
import { useOnlineStatus } from '../../../platform/pwa/network'
import { Notice } from '../../ui/feedback'

interface OnboardingPageProps {
  locale: AppLocale
  step: OnboardingStepKey
}

/** After the legal text changes, the boxes ticked for the old text start empty again. */
function renewedConsent(step: OnboardingStepKey): Record<string, string> {
  if (step !== 'consent' || new URLSearchParams(window.location.search).get('renew') !== '1') return {}
  return { termsAccepted: '', privacyAccepted: '', healthDataConsent: '' }
}

export function OnboardingPage({ locale, step }: OnboardingPageProps) {
  const { t } = useTranslation()
  const online = useOnlineStatus()
  const [, navigate] = useLocation()
  const queryClient = useQueryClient()
  const { user, status } = useAuth()
  const currentIndex = Math.max(0, onboardingSections.findIndex((section) => section.key === step))
  const section = onboardingSections[currentIndex]
  const unsavedQueryKey = useMemo(() => ['onboarding-unsaved', user?.id, step] as const, [step, user?.id])
  const [valueEdits, setValueEdits] = useState<Record<string, string>>(
    () => queryClient.getQueryData<Record<string, string>>(unsavedQueryKey) ?? renewedConsent(step),
  )
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saving, setSaving] = useState(false)
  const [pageError, setPageError] = useState('')
  const [extrasOpen, setExtrasOpen] = useState<boolean | null>(null)
  const flowIdRef = useRef(crypto.randomUUID())
  const unsavedIdentityRef = useRef(user ? `${user.id}:${step}` : '')
  const cardRef = useRef<HTMLDivElement>(null)

  const draftQuery = useQuery({
    queryKey: ['onboarding-draft', user?.id],
    queryFn: () => loadOnboardingDraft(user!.id),
    enabled: Boolean(user),
  })

  const values = useMemo<Record<string, string>>(
    () => ({
      ...onboardingDefaultValues,
      ...(draftQuery.data?.values ?? {}),
      ...valueEdits,
      country: Object.prototype.hasOwnProperty.call(valueEdits, 'country')
        ? valueEdits.country
        : draftQuery.data?.values?.country || APP_CONFIG.homeCountry,
    }),
    [draftQuery.data?.values, valueEdits],
  )
  const onboardingFlowId = values.onboardingFlowId || flowIdRef.current
  const healthOutcome = healthScreeningOutcome(values)
  const blockedReason = generationBlockedReason(values, locale)
  const resumeStep = earliestIncompleteStep(values, locale)

  useEffect(() => {
    if (!user) return
    const identity = `${user.id}:${step}`
    if (unsavedIdentityRef.current !== identity) {
      unsavedIdentityRef.current = identity
      setValueEdits(queryClient.getQueryData<Record<string, string>>(unsavedQueryKey) ?? {})
      return
    }
    queryClient.setQueryData(unsavedQueryKey, valueEdits)
  }, [queryClient, step, unsavedQueryKey, user, valueEdits])

  useEffect(() => {
    if (user && draftQuery.isSuccess && !canVisitStep(step, values, locale)) {
      navigate(localizedPath(locale, `/onboarding/${resumeStep}`), { replace: true })
    }
  }, [draftQuery.isSuccess, locale, navigate, resumeStep, step, user, values])

  const healthStopped = section.key === 'health' && isHealthCollectingStopped(values)
  const visibleFields = section.fields.filter((field) => isFieldVisible(field, values) && !(healthStopped && field.extra))
  const mainFields = visibleFields.filter((field) => !field.extra && field.key !== 'trainingDays')
  const extraFields = visibleFields.filter((field) => field.extra)
  const extrasAnswered = extraFields.some((field) => (values[field.key] ?? '') !== (field.defaultValue ?? ''))
  const extrasShown = (extrasOpen ?? extrasAnswered) || extraFields.some((field) => errors[field.key])

  if (status === 'loading' || draftQuery.isLoading) {
    return <PageSkeleton />
  }
  if (!user) {
    return (
      <main className="guard-page screen-enter">
        <BrandLockup />
        <p>{t('auth.subtitle')}</p>
        <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/auth/sign-in')}>{t('common.signIn')}</Link>
      </main>
    )
  }
  if (draftQuery.isError) {
    return (
      <main className="guard-page screen-enter">
        <BrandLockup />
        <p>{locale === 'fa' ? 'پاسخ‌هایت باز نشد. اینترنت را بررسی کن و دوباره امتحان کن.' : 'Your answers did not load. Check your connection and try again.'}</p>
        <Button onClick={() => void draftQuery.refetch()}>{locale === 'fa' ? 'تلاش دوباره' : 'Retry'}</Button>
      </main>
    )
  }

  function updateValue(field: OnboardingField, value: string) {
    const nextValue = field.kind === 'number' ? sanitizeLocalizedNumberInput(value, field.step !== 1, field.maxDigits) : value
    const changes: Record<string, string> = { [field.key]: nextValue }
    if (field.key === 'allergies' && !selectedValues(nextValue).includes(UNMAPPED_ALLERGEN)) changes.otherAllergy = ''
    if (field.key === 'trainingWeekdays') changes.trainingDays = nextValue ? String(selectedValues(nextValue).length) : ''
    setValueEdits((current) => ({ ...current, ...changes }))
    setErrors((current) => {
      const next = { ...current }
      delete next[field.key]
      if (field.key === 'trainingWeekdays') delete next.trainingDays
      return next
    })
  }

  function chooseNoTraining() {
    setValueEdits((current) => ({ ...current, trainingDays: '0', trainingWeekdays: '' }))
    setErrors({})
  }

  async function persist(nextStep: OnboardingStepKey, extra: Record<string, string> = {}) {
    setSaving(true)
    setPageError('')
    try {
      const savedValues = {
        ...values,
        ...extra,
        onboardingFlowId,
        locale: locale === 'fa' ? 'fa-IR' : 'en-US',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      }
      await saveOnboardingDraft(user!.id, nextStep, savedValues)
      queryClient.setQueryData(['onboarding-draft', user!.id], { currentStep: nextStep, values: savedValues })
      queryClient.removeQueries({ queryKey: unsavedQueryKey, exact: true })
      return true
    } catch {
      setPageError(locale === 'fa' ? 'ذخیره انجام نشد. اتصال را بررسی و دوباره تلاش کن.' : 'We could not save this section. Check your connection and try again.')
      return false
    } finally {
      setSaving(false)
    }
  }

  async function next() {
    if (saving || !online) return
    if (healthStopped) return
    const nextErrors = validateSection(section, values, locale)
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors)
      window.requestAnimationFrame(() => cardRef.current?.querySelector<HTMLElement>('[aria-invalid="true"], .has-error input')?.focus())
      return
    }
    const nextStep = nextOnboardingStep(section.key)
    if (await persist(nextStep)) navigate(localizedPath(locale, `/onboarding/${nextStep}`))
  }

  async function previous() {
    if (saving || !online) return
    const previousStep = previousOnboardingStep(section.key)
    if (await persist(previousStep)) navigate(localizedPath(locale, `/onboarding/${previousStep}`))
  }

  async function removeReport() {
    if (saving || !online) return
    setSaving(true)
    setPageError('')
    const clearedValues = {
      ...values,
      bodyReportId: '',
      bodyReportPath: '',
      bodySource: '',
    }
    if (values.bodyReportId && values.bodyReportPath) {
      try {
        await saveOnboardingDraft(user!.id, 'goal', clearedValues)
        await discardBodyReport(user!.id, values.bodyReportId, values.bodyReportPath)
      } catch {
        await saveOnboardingDraft(user!.id, 'goal', values).catch(() => undefined)
        setPageError(locale === 'fa'
          ? 'فایل پاک نشد. اینترنت را بررسی کن و دوباره امتحان کن.'
          : 'The file was not removed. Check your connection and try again.')
        setSaving(false)
        return
      }
    }
    queryClient.setQueryData(['onboarding-draft', user!.id], { currentStep: 'goal', values: clearedValues })
    setValueEdits((current) => ({ ...current, bodyReportId: '', bodyReportPath: '', bodySource: '' }))
    setPageError('')
    setSaving(false)
  }

  async function saveAndExitHealth() {
    if (saving || !online) return
    if (await persist('health')) navigate(localizedPath(locale, '/app/today'))
  }

  async function finishSetup() {
    if (saving || !online) {
      setPageError(t('onboarding.offlineReview'))
      return
    }
    if (onboardingSections.some((item) => Object.keys(validateSection(item, values, locale)).length > 0)) {
      setPageError(locale === 'fa' ? 'یکی از پاسخ‌های لازم خالی مانده. بخش ناقص را باز کن و کاملش کن.' : 'One of the needed answers is missing. Open that section and fill it in.')
      return
    }
    if (blockedReason) {
      setPageError(blockedReason)
      return
    }
    setSaving(true)
    setPageError('')
    try {
      const payload = prepareCompletionValues({
        ...values,
        onboardingFlowId,
        locale: locale === 'fa' ? 'fa-IR' : 'en-US',
        timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      })
      await saveOnboardingDraft(user!.id, 'review', payload)
      queryClient.setQueryData(['onboarding-draft', user!.id], { currentStep: 'review', values: payload })
      queryClient.removeQueries({ queryKey: unsavedQueryKey, exact: true })
      try {
        await saveOnboardingBodyMeasurements(user!.id, onboardingFlowId, values)
      } catch {
        setPageError(locale === 'fa'
          ? 'اندازه‌های بدن ذخیره نشد. اینترنت را بررسی کن و دوباره بزن.'
          : 'Your body measurements were not saved. Check your connection and try again.')
        return
      }
      const completion = await completeOnboarding(`${onboardingFlowId}:complete:${completionFingerprint(payload)}`)
      if (completion.status === 'automation_blocked') {
        setPageError(blockedReason || (locale === 'fa'
          ? 'پاسخ‌هایت ذخیره شد، اما برنامه‌ی خودکار برای شرایطت مناسب نیست.'
          : 'Your answers are saved, but an automatic plan does not suit your situation.'))
        return
      }
      await queryClient.invalidateQueries({ queryKey: ['active-plan'] })
      trackProductEvent({ ...eventContext(locale, productRegion, 'external'), event_name: 'onboarding_completed', surface: 'onboarding', action_kind: null, outcome: 'completed' })
      navigate(postOnboardingPath(locale))
    } catch {
      setPageError(t('onboarding.saveConflict'))
    } finally {
      setSaving(false)
    }
  }

  const showContinue = section.key !== 'review' && !healthStopped
  const productRegion = values.country
    ? values.country === 'IR' ? 'ir' : 'intl'
    : undefined
  const reviewIds = reviewInventoryIds({
    automationBlocked: Boolean(blockedReason),
    giftCampaign: 'unknown',
    membership: 'none',
    productRegion,
  })

  const fieldProps = (field: OnboardingField) => ({
    error: errors[field.key] ?? (field.key === 'trainingWeekdays' ? errors.trainingDays : undefined),
    field,
    locale,
    noTraining: values.trainingDays === '0',
    onChange: (value: string) => updateValue(field, value),
    onNoTraining: chooseNoTraining,
    placeholder: fieldPlaceholder(field.key, values.trainingLocation, t),
    required: isFieldRequired(field, values),
    value: values[field.key] ?? '',
  })
  const lead = section.key === 'review' || healthStopped ? '' : t(`onboarding.lead.${section.key}`, { defaultValue: '' })
  const backButton = currentIndex === 0 ? <span /> : (
    <Button disabled={!online || saving} onClick={previous} variant="ghost"><ChevronLeft className="directional-icon" size={18} />{t('common.back')}</Button>
  )

  return (
    <div className="onboarding-page screen-enter">
      <header className="onboarding-header">
        <Link href={localizedPath(locale)}><BrandLockup compact /></Link>
        <Link className="text-button" href={localizedPath(locale, '/app/today')}>{t('onboarding.finishLater')}</Link>
      </header>
      <main className="onboarding-layout">
        <aside className="onboarding-sidebar">
          <h1>{t('onboarding.title')}</h1>
          <p>{t('onboarding.subtitle')}</p>
          <OnboardingProgress current={currentIndex} locale={locale} percent={onboardingProgressPercent(step)} title={t(section.titleKey)} total={onboardingSections.length} />
          <ol aria-label={locale === 'fa' ? 'بخش‌های پرسش‌ها' : 'Question sections'} className="onboarding-path">
            {onboardingSections.map((item, index) => (
              <li
                aria-current={index === currentIndex ? 'step' : undefined}
                className={index < currentIndex ? 'is-done' : index === currentIndex ? 'is-current' : undefined}
                key={item.key}
              >
                <i aria-hidden="true" />
                <bdi>{t(item.titleKey)}</bdi>
              </li>
            ))}
          </ol>
        </aside>
        <div className="onboarding-card" ref={cardRef}>
          <div className="onboarding-card__head">
            <h2 className="onboarding-card__title">{t(section.titleKey)}</h2>
            {lead ? <p>{lead}</p> : null}
          </div>
          {!online ? <Notice tone="warning">{section.key === 'review' ? t('onboarding.offlineReview') : (locale === 'fa' ? 'اینترنت قطع است. پاسخ‌هایت همین‌جا می‌ماند؛ وصل که شدی ادامه بده.' : 'You are offline. Your answers stay on this page; continue when you are back.')}</Notice> : null}
          {mainFields.length > 0 ? (
            <div className={`onboarding-fields onboarding-fields--${section.key}`}>
              {mainFields.map((field) => <DynamicField key={field.key} {...fieldProps(field)} />)}
            </div>
          ) : null}
          {section.key === 'goal' && values.bodyReportPath ? (
            <Notice live={false} action={<Button disabled={saving || !online} onClick={() => void removeReport()} variant="ghost">{t('onboarding.removeFile')}</Button>}>{t('onboarding.reportAttached')}</Notice>
          ) : null}
          {section.key === 'food' && values.allergies?.includes(UNMAPPED_ALLERGEN) ? <Notice tone="warning">{blockedReason}</Notice> : null}
          {section.key === 'health' ? <HealthOutcome outcome={healthOutcome} /> : null}
          {extraFields.length > 0 ? (
            <details className="onboarding-extra" onToggle={(event) => setExtrasOpen(event.currentTarget.open)} open={extrasShown}>
              <summary>{t(`onboarding.extra.${section.key}`)}</summary>
              <div className="onboarding-fields">
                {extraFields.map((field) => <DynamicField key={field.key} {...fieldProps(field)} />)}
              </div>
            </details>
          ) : null}
          {section.key === 'review' ? (
            <div className="onboarding-review" data-inventory={reviewIds.join(' ')}>
              <p>{t('onboarding.reviewCopy')}</p>
              <ReviewGrid locale={locale} values={prepareCompletionValues(values)} />
              {blockedReason ? <Notice live={false} tone="warning">{blockedReason}</Notice> : null}
            </div>
          ) : null}
          {pageError ? <Notice tone="error">{pageError}</Notice> : null}
          <div className="onboarding-actions">
            {backButton}
            {healthStopped ? (
              <div className="onboarding-actions__stop">
                <Button disabled={!online} loading={saving} onClick={() => void saveAndExitHealth()} variant="secondary">{t('onboarding.saveAndExit')}</Button>
                <Link className="orbit-button orbit-button--primary" href={localizedPath(locale, '/safety')}>{t('onboarding.safetyGuidance')}</Link>
              </div>
            ) : showContinue ? (
              <Button disabled={!online} loading={saving} onClick={next}>{t('common.continue')}<ArrowRight className="directional-icon" size={18} /></Button>
            ) : (
              <Button disabled={!online || Boolean(blockedReason)} loading={saving} onClick={finishSetup}>{t('onboarding.reviewFinish')}<ArrowRight className="directional-icon" size={18} /></Button>
            )}
          </div>
        </div>
      </main>
    </div>
  )
}

function completionFingerprint(values: Record<string, string>) {
  const serialized = JSON.stringify(Object.entries(values).sort(([left], [right]) => left.localeCompare(right)))
  let first = 0x811c9dc5
  let second = 0x9e3779b9
  for (let index = 0; index < serialized.length; index += 1) {
    const code = serialized.charCodeAt(index)
    first = Math.imul(first ^ code, 0x01000193)
    second = Math.imul(second ^ code, 0x85ebca6b)
  }
  return `${(first >>> 0).toString(36)}${(second >>> 0).toString(36)}`
}

function fieldPlaceholder(fieldKey: string, trainingLocation: string | undefined, translate: (key: string) => string) {
  if (fieldKey === 'equipment' && trainingLocation === 'home') return translate('onboarding.homeEquipmentHint')
  if (fieldKey === 'equipment' && trainingLocation === 'gym') return translate('onboarding.gymEquipmentHint')
  if (fieldKey === 'workSchedule') return translate('onboarding.scheduleHint')
  if (fieldKey === 'requestedMealPattern') return translate('onboarding.mealPatternHint')
  return undefined
}

/** One stroke per section: the same line the finished month is drawn with. */
function OnboardingProgress({
  current,
  locale,
  percent,
  title,
  total,
}: {
  current: number
  locale: AppLocale
  percent: number
  title: string
  total: number
}) {
  const { t } = useTranslation()
  const display = formatNumber(percent / 100, locale, { style: 'percent', maximumFractionDigits: 0 })

  return (
    <div
      aria-label={t('onboarding.progressLabel')}
      aria-valuemax={100}
      aria-valuemin={0}
      aria-valuenow={percent}
      aria-valuetext={`${title}, ${display}`}
      className="onboarding-progress"
      role="progressbar"
    >
      <Strokes items={Array.from({ length: total }, (_, index) => ({ state: index < current ? 'done' as const : index === current ? 'now' as const : 'next' as const }))} />
      <span>{locale === 'fa' ? `${formatNumber(current + 1, locale)} از ${formatNumber(total, locale)}` : `${current + 1} of ${total}`}</span>
    </div>
  )
}

function HealthOutcome({ outcome }: { outcome: ReturnType<typeof healthScreeningOutcome> }) {
  const { t } = useTranslation()
  if (outcome === 'blocked') {
    return (
      <div className="onboarding-stop" role="alert">
        <AlertOctagon size={18} />
        <h3>{t('onboarding.healthBlocked')}</h3>
        <p>{t('onboarding.healthBlockedCopy')}</p>
      </div>
    )
  }
  if (outcome === 'urgent') {
    return (
      <div className="onboarding-stop onboarding-stop--urgent" role="alert">
        <AlertOctagon size={18} />
        <h3>{t('onboarding.healthUrgent')}</h3>
        <p>{t('onboarding.healthUrgentCopy')}</p>
      </div>
    )
  }
  return null
}

function DynamicField({
  field,
  value,
  error,
  onChange,
  onNoTraining,
  noTraining,
  locale,
  required,
  placeholder,
}: {
  field: OnboardingField
  value: string
  error?: string
  onChange: (value: string) => void
  onNoTraining: () => void
  noTraining: boolean
  locale: AppLocale
  required?: boolean
  placeholder?: string
}) {
  const { t } = useTranslation()
  if (field.kind === 'date') {
    return <LocalizedDatePicker error={error} label={t(field.labelKey)} locale={locale} onChange={onChange} purpose={field.key === 'birthDate' ? 'birth' : 'report'} required={required} value={value} />
  }
  if (field.optionSource === 'countries') {
    return <CountryCombobox error={error} label={t(field.labelKey)} locale={locale} onChange={onChange} required={required} value={value} />
  }
  if (field.kind === 'select') {
    const options = field.options?.map((option) => ({ value: option.value, label: t(option.labelKey) })) ?? []
    return <ChoiceField error={error} inline={options.length === 2 && options[0].value === 'no'} label={t(field.labelKey)} onChange={onChange} options={options} required={required} value={value} />
  }
  if (field.kind === 'checkbox') {
    const policyPath = field.key === 'termsAccepted' ? '/terms' : '/privacy'
    return (
      <Checkbox
        checked={value === 'yes'}
        className="onboarding-checkbox"
        error={error}
        label={t(field.labelKey)}
        onChange={(event) => onChange(event.target.checked ? 'yes' : '')}
        required={required}
      >
        <Link className="orbit-check__link" href={localizedPath(locale, policyPath)} onClick={(event) => event.stopPropagation()} target="_blank">{locale === 'fa' ? 'خواندن متن' : 'Read the text'}</Link>
      </Checkbox>
    )
  }
  if (field.kind === 'multiselect') {
    const weekdays = field.key === 'trainingWeekdays'
    const options = (weekdays ? weekdayOptionsForLocale(locale) : field.options ?? []).map((option) => ({ value: option.value, label: t(option.labelKey) }))
    return (
      <MultiChoiceField
        error={error}
       
        label={t(field.labelKey)}
        noneLabel={weekdays ? t('onboarding.notTraining') : undefined}
        noneSelected={noTraining}
        onChange={(next) => onChange(next.join(','))}
        onNone={weekdays ? onNoTraining : undefined}
        options={options}
        required={required}
        values={selectedValues(value)}
      />
    )
  }
  if (field.kind === 'textarea') {
    return <Textarea error={error} label={t(field.labelKey)} maxLength={field.maxLength} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} required={required} rows={2} value={value} />
  }
  if (field.kind === 'time') {
    return <LocalizedTimePicker error={error} label={t(field.labelKey)} locale={locale} onChange={onChange} required={required} value={value} />
  }
  if (field.kind === 'number' && field.stepper) {
    return (
      <NumberStepper
        decreaseLabel={t('onboarding.stepperDecrease')}
        error={error}
        fallback={Number(field.defaultValue ?? field.min ?? 0)}
        increaseLabel={t('onboarding.stepperIncrease')}
        label={t(field.labelKey)}
        locale={locale}
        max={field.max ?? 4}
        min={field.min ?? 0}
        onChange={onChange}
        required={required}
        step={field.step ?? 1}
        value={value}
      />
    )
  }
  return (
    <Input
      error={error}
      inputMode={field.kind === 'number' ? 'decimal' : undefined}
      label={t(field.labelKey)}
      max={field.max}
      maxLength={field.maxLength}
      min={field.min}
      onChange={(event) => onChange(event.target.value)}
      required={required}
      step={field.step}
      type={field.kind === 'number' ? 'text' : field.kind}
      value={field.kind === 'number' ? showNumberInput(value, locale) : value}
    />
  )
}

function ReviewGrid({
  locale,
  values,
}: {
  locale: AppLocale
  values: Record<string, string>
}) {
  const { t } = useTranslation()
  const weight = Number(values.weightKg)

  function optionLabel(fieldKey: string, value: string) {
    if (!value) return '—'
    const labelKey = onboardingOptionLabelKey(fieldKey, value)
    return labelKey ? t(labelKey) : value
  }

  function optionList(fieldKey: string, value: string) {
    return value ? value.split(',').filter(Boolean).map((item) => optionLabel(fieldKey, item)).join(locale === 'fa' ? '، ' : ', ') : '—'
  }

  const joinDetails = (...parts: Array<string | undefined>) => parts.filter((part) => part && part !== '—').join(' · ') || '—'
  const mealCount = formatNumber(Number(values.requestedMealCount || 3), locale)
  const mealCountLabel = `${mealCount} ${locale === 'fa' ? 'وعده' : 'meals'}`
  const mealPattern = values.requestedMealPattern === mealCountLabel
    ? undefined
    : values.requestedMealPattern?.startsWith(`${mealCountLabel}. `)
      ? values.requestedMealPattern.slice(mealCountLabel.length + 2)
      : values.requestedMealPattern

  const items = [
    { step: 'basics' as const, label: locale === 'fa' ? 'درباره‌ی تو' : 'About you', value: joinDetails(values.firstName, optionLabel('sex', values.sex), values.birthDate ? formatLocalizedDate(values.birthDate, locale) : '—', values.country ? countryName(values.country, locale) : '—', Number.isFinite(weight) && values.weightKg ? `${formatNumber(weight, locale, { maximumFractionDigits: 1 })} ${locale === 'fa' ? 'کیلوگرم' : 'kg'}` : '—', values.heightCm ? `${formatNumber(Number(values.heightCm), locale, { maximumFractionDigits: 1 })} ${locale === 'fa' ? 'سانتی‌متر' : 'cm'}` : '—') },
    { step: 'goal' as const, label: locale === 'fa' ? 'هدف' : 'Goal', value: joinDetails(optionLabel('goalType', values.goalType), values.targetWeightKg ? `${locale === 'fa' ? 'هدف' : 'target'} ${formatNumber(Number(values.targetWeightKg), locale, { maximumFractionDigits: 1 })} ${locale === 'fa' ? 'کیلوگرم' : 'kg'}` : undefined, values.waistCm ? `${locale === 'fa' ? 'دور کمر' : 'waist'} ${formatNumber(Number(values.waistCm), locale, { maximumFractionDigits: 1 })} ${locale === 'fa' ? 'سانتی‌متر' : 'cm'}` : undefined, values.bodyFatPercent ? `${locale === 'fa' ? 'چربی' : 'body fat'} ${formatNumber(Number(values.bodyFatPercent) / 100, locale, { style: 'percent', maximumFractionDigits: 1 })}` : undefined) },
    { step: 'health' as const, label: t('onboarding.health'), value: joinDetails(healthScreeningOutcome(values) === 'eligible' ? (locale === 'fa' ? 'مشکلی ثبت نشده' : 'Nothing that blocks a plan') : (locale === 'fa' ? 'نیاز به نظر پزشک' : 'Needs a doctor’s advice'), values.injuryLimitation === 'yes' ? `${locale === 'fa' ? 'آسیب' : 'Injury'}: ${optionList('injuryAreas', values.injuryAreas)}` : undefined, values.medications, values.medicalNotes, values.supplements) },
    { step: 'food' as const, label: locale === 'fa' ? 'غذا' : 'Food', value: joinDetails(optionLabel('dietStyle', values.dietStyle), `${locale === 'fa' ? 'حساسیت' : 'Allergies'}: ${optionList('allergies', values.allergies)}`, values.otherAllergy, values.dislikedFoods ? `${locale === 'fa' ? 'پرهیز' : 'Avoid'}: ${values.dislikedFoods}` : undefined, values.favoriteFoods, mealPattern, `${mealCountLabel} / ${formatNumber(Number(values.preferredOptionCount || 3), locale)} ${locale === 'fa' ? 'گزینه' : 'options'}`, values.cookingConstraints) },
    { step: 'training' as const, label: locale === 'fa' ? 'تمرین' : 'Training', value: joinDetails(Number(values.trainingDays) > 0 ? `${formatNumber(Number(values.trainingDays), locale)} ${locale === 'fa' ? 'روز در هفته' : 'days a week'}` : t('onboarding.notTraining'), optionLabel('primaryActivity', values.primaryActivity), optionLabel('trainingExperience', values.trainingExperience), optionLabel('trainingLocation', values.trainingLocation), values.trainingDuration ? `${formatNumber(Number(values.trainingDuration), locale)} ${locale === 'fa' ? 'دقیقه' : 'min'}` : undefined, values.trainingWeekdays ? optionList('trainingWeekdays', values.trainingWeekdays) : undefined, values.trainingStartTime && locale === 'fa' ? values.trainingStartTime.replace(/\d/g, (digit) => formatNumber(Number(digit), locale)) : values.trainingStartTime, values.trainingAvailability, values.equipment, values.workSchedule) },
    { step: 'consent' as const, label: locale === 'fa' ? 'رضایت‌ها' : 'Consents', value: values.termsAccepted === 'yes' && values.privacyAccepted === 'yes' && values.healthDataConsent === 'yes' ? (locale === 'fa' ? 'هر سه مورد را پذیرفته‌ای' : 'You accepted all three') : '—' },
  ]
  return (
    <dl className="review-grid">
      {items.map((item) => (
        <div key={`${item.step}-${item.label}`}>
          <dt>{item.label}</dt>
          <dd>
            <span>{item.value}</span>
            <Link className="review-grid__edit" href={localizedPath(locale, `/onboarding/${item.step}`)}>{`${t('onboarding.editSection')} ${item.label}`}</Link>
          </dd>
        </div>
      ))}
    </dl>
  )
}
