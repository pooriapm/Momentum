import type { AppLocale } from '../../platform/i18n/catalog'
import {
  D11_STEP_ORDER,
  TRAINING_DURATION_PRESETS,
  ageFromBirthDate,
  hasUnmappedAllergen,
  onboardingDefaultValues,
  onboardingFieldByKey,
  onboardingSections,
  type OnboardingStepKey,
  validateSection,
} from './schema'

export type HealthScreeningOutcome = 'incomplete' | 'eligible' | 'blocked' | 'urgent'

export function healthScreeningOutcome(values: Record<string, string>): HealthScreeningOutcome {
  if (values.urgentSymptoms === 'yes') return 'urgent'
  if (
    values.pregnancyOrBreastfeeding === 'yes' ||
    values.eatingDisorderHistory === 'yes' ||
    values.highRiskCondition === 'yes'
  ) {
    return 'blocked'
  }
  const health = onboardingSections.find((section) => section.key === 'health')!
  if (Object.keys(validateSection(health, values)).length > 0) return 'incomplete'
  return 'eligible'
}

export function isHealthCollectingStopped(values: Record<string, string>) {
  const outcome = healthScreeningOutcome(values)
  return outcome === 'blocked' || outcome === 'urgent'
}

export function onboardingProgressPercent(step: OnboardingStepKey) {
  const currentIndex = Math.max(0, D11_STEP_ORDER.indexOf(step))
  const lastIndex = Math.max(1, D11_STEP_ORDER.length - 1)
  return Math.round((currentIndex / lastIndex) * 100)
}

export function isSectionComplete(step: OnboardingStepKey, values: Record<string, string>, locale: AppLocale = 'en') {
  const section = onboardingSections.find((item) => item.key === step)
  if (!section) return false
  if (step === 'review') return false
  if (step === 'health' && isHealthCollectingStopped(values)) return true
  return Object.keys(validateSection(section, values, locale)).length === 0
}

export function canVisitStep(step: OnboardingStepKey, values: Record<string, string>, locale: AppLocale = 'en') {
  const targetIndex = D11_STEP_ORDER.indexOf(step)
  if (targetIndex <= 0) return true
  const basicsComplete = isSectionComplete('basics', values, locale)
  if (!basicsComplete) return step === 'basics'
  const outcome = healthScreeningOutcome(values)
  if (outcome === 'blocked' || outcome === 'urgent') return step === 'basics' || step === 'consent' || step === 'health'
  for (const candidate of D11_STEP_ORDER.slice(0, targetIndex)) {
    if (!isSectionComplete(candidate, values, locale)) return false
  }
  return true
}

export function earliestIncompleteStep(values: Record<string, string>, locale: AppLocale = 'en'): OnboardingStepKey {
  for (const step of D11_STEP_ORDER) {
    if (step === 'review') return 'review'
    if (step === 'health' && healthScreeningOutcome(values) !== 'eligible') return 'health'
    if (isSectionComplete(step, values, locale)) continue
    return step
  }
  return 'review'
}

export function nextOnboardingStep(step: OnboardingStepKey): OnboardingStepKey {
  const index = D11_STEP_ORDER.indexOf(step)
  return D11_STEP_ORDER[Math.min(index + 1, D11_STEP_ORDER.length - 1)]
}

export function previousOnboardingStep(step: OnboardingStepKey): OnboardingStepKey {
  const index = D11_STEP_ORDER.indexOf(step)
  return D11_STEP_ORDER[Math.max(index - 1, 0)]
}

export function resolvedTrainingDuration(values: Record<string, string>) {
  const preset = values.trainingDurationPreset
  if (preset && (TRAINING_DURATION_PRESETS as readonly string[]).includes(preset)) return preset
  return values.trainingDuration || onboardingDefaultValues.trainingDuration
}

function completionLocale(values: Record<string, string>): AppLocale {
  return values.locale?.toLowerCase().startsWith('fa') ? 'fa' : 'en'
}

function mealCountPhrase(count: string, locale: AppLocale) {
  const normalized = ['2', '3', '4', '5', '6'].includes(count) ? count : '3'
  if (locale === 'fa') {
    const digit = '۰۱۲۳۴۵۶۷۸۹'[Number(normalized)]
    return `${digit} وعده`
  }
  return `${normalized} meals`
}

export function composeRequestedMealPattern(values: Record<string, string>, locale: AppLocale = 'en') {
  const count = values.requestedMealCount?.trim() || '3'
  const label = mealCountPhrase(count, locale)
  const notes = values.requestedMealPattern?.trim() ?? ''
  if (!notes || notes === label) return label
  if (notes.startsWith(`${label}.`) || notes.startsWith(`${label} `)) return notes
  return `${label}. ${notes}`
}

function clampPreferredOptionCount(raw: string | undefined) {
  const field = onboardingFieldByKey('preferredOptionCount')
  const min = field?.min ?? 1
  const max = field?.max ?? 4
  const fallback = Number(field?.defaultValue ?? 3)
  const n = Number(raw)
  if (!Number.isFinite(n)) return String(fallback)
  return String(Math.min(max, Math.max(min, Math.round(n))))
}

/** Written lists the server splits into items on Latin commas and new lines. */
const LIST_FIELDS = [
  'favoriteFoods', 'dislikedFoods', 'cookingConstraints', 'equipment',
  'restaurantPreferences', 'groceryPreferences', 'medications', 'supplements',
] as const

export function prepareCompletionValues(values: Record<string, string>) {
  const next = { ...values }
  // On a Persian keyboard a list is written with ، and ؛, which the server would keep as one long item.
  for (const key of LIST_FIELDS) if (next[key]) next[key] = next[key].replace(/\s*[،؛]\s*/g, ', ')
  if (next.goalType === 'maintenance') delete next.targetWeightKg
  if (next.goalType && next.goalType !== 'maintenance' && !next.targetWeightKg?.trim()) {
    next.targetWeightKg = next.weightKg
  }
  if (next.trainingDays && Number(next.trainingDays) > 0) {
    next.trainingDuration = resolvedTrainingDuration(next)
  } else if (Number(next.trainingDays) === 0) {
    ;[
      'trainingDurationPreset', 'trainingDuration', 'trainingLocation', 'primaryActivity',
      'trainingExperience', 'trainingWeekdays', 'trainingStartTime', 'trainingAvailability', 'equipment',
    ].forEach((key) => delete next[key])
  }
  // The server keeps an explicit adult answer; the birth date is where it comes from.
  const age = ageFromBirthDate(next.birthDate ?? '')
  if (age != null) next.adultConfirmed = age >= 18 ? 'yes' : 'no'
  // Free-text context the server wants to be present, even when there is nothing to say.
  const nothingFixed = completionLocale(next) === 'fa' ? 'محدودیت خاصی ندارم' : 'No fixed limits'
  if (!next.workSchedule?.trim()) next.workSchedule = nothingFixed
  if (Number(next.trainingDays) > 0 && !next.trainingAvailability?.trim()) next.trainingAvailability = nothingFixed
  if (!(Number(next.restaurantMealsPerWeek) > 0)) delete next.restaurantPreferences
  else if (!next.restaurantPreferences?.trim()) next.restaurantPreferences = nothingFixed
  const measured = Boolean(next.bodyFatPercent?.trim() || next.waistCm?.trim())
  next.bodySkipped = measured || next.bodyReportPath ? '' : 'yes'
  if (measured && next.bodySource !== 'report') next.bodySource = 'manual'
  if (next.bodySkipped === 'yes') {
    ;['bodySource', 'bodyFatPercent', 'waistCm', 'bodyReportDate', 'bodyReportPath', 'bodyReportId']
      .forEach((key) => delete next[key])
  }
  next.requestedMealPattern = composeRequestedMealPattern(next, completionLocale(next))
  next.preferredOptionCount = clampPreferredOptionCount(next.preferredOptionCount)
  return next
}

export function hasMeaningfulDraft(values: Record<string, string>) {
  return Object.entries(values).some(([key, value]) => {
    if (!value?.trim()) return false
    if (onboardingDefaultValues[key] === value) return false
    if (key === 'onboardingFlowId' || key === 'locale' || key === 'timezone') return false
    return true
  })
}

export function generationBlockedReason(values: Record<string, string>, locale: AppLocale = 'en') {
  const fa = locale === 'fa'
  const outcome = healthScreeningOutcome(values)
  if (outcome === 'urgent') {
    return fa
      ? 'اگر علامت شدید یا ناگهانی داری، همین حالا با اورژانس تماس بگیر.'
      : 'For severe or sudden symptoms, call your local emergency services now.'
  }
  if (outcome === 'blocked') {
    return fa
      ? 'با پاسخ‌هایی که دادی، برنامه باید زیر نظر پزشک یا متخصص تغذیه نوشته شود.'
      : 'With these answers, a plan should come from a doctor or dietitian.'
  }
  if (hasUnmappedAllergen(values)) {
    return fa
      ? 'حساسیتی که در فهرست نیست را نمی‌توانیم در برنامه کنترل کنیم، پس فعلا برنامه نمی‌سازیم.'
      : 'We cannot check an allergy that is not on the list, so we do not build a plan with it yet.'
  }
  return ''
}
