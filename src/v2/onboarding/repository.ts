import { requireSupabase } from '../../platform/data/supabase'
import type { AppLocale } from '../../platform/i18n/catalog'
import { assertOnline } from '../../platform/pwa/network'
import {
  bodyCompositionConfirmationSchema,
  generationResponseSchema,
  onboardingCompletionSchema,
  starterPlanResponseSchema,
} from '../data/contracts'
import type { OnboardingStepKey } from './schema'

function isOwnedBodyReportPath(userId: string, path: string) {
  const parts = path.split('/')
  return parts.length === 2 && parts[0] === userId && parts[1].length > 0
}

export async function loadOnboardingDraft(userId: string) {
  const client = requireSupabase()
  const { data, error } = await client
    .from('onboarding_drafts')
    .select('current_step,payload')
    .eq('user_id', userId)
    .maybeSingle()
  if (error) {
    throw error
  }
  return {
    currentStep: (data?.current_step ?? 'basics') as OnboardingStepKey,
    values: (data?.payload ?? {}) as Record<string, string>,
  }
}

export async function saveOnboardingDraft(userId: string, currentStep: OnboardingStepKey, values: Record<string, string>) {
  assertOnline()
  const client = requireSupabase()
  const { error } = await client.from('onboarding_drafts').upsert(
    { user_id: userId, current_step: currentStep, payload: values },
    { onConflict: 'user_id' },
  )
  if (error) {
    throw error
  }
}

export async function deleteOnboardingDraft(userId: string) {
  assertOnline()
  const client = requireSupabase()
  const { error } = await client.from('onboarding_drafts').delete().eq('user_id', userId)
  if (error) throw error
}

export async function discardBodyReport(userId: string, measurementId: string, path: string) {
  assertOnline()
  if (!isOwnedBodyReportPath(userId, path)) throw new Error('body_report_path_not_owned')
  const client = requireSupabase()
  const { error: storageError } = await client.storage.from('body-composition').remove([path])
  if (storageError) throw storageError
  const { data, error: recordError } = await client
    .from('body_composition_measurements')
    .delete()
    .eq('id', measurementId)
    .eq('user_id', userId)
    .select('id')
  if (recordError) throw recordError
  if (!Array.isArray(data) || data.length !== 1) throw new Error('body_report_delete_not_confirmed')
}

export async function saveOnboardingBodyMeasurements(
  userId: string,
  flowId: string,
  values: Record<string, string>,
) {
  assertOnline()
  const client = requireSupabase()
  const marker = `onboarding-flow:${flowId}`
  const { data: existing, error: lookupError } = await client
    .from('body_composition_measurements')
    .select('id')
    .eq('user_id', userId)
    .eq('source_type', 'manual')
    .eq('extraction_status', 'not_requested')
    .contains('notes', [marker])
    .maybeSingle()
  if (lookupError) throw lookupError

  const bodyFatPercent = values.bodyFatPercent?.trim() ? Number(values.bodyFatPercent) : null
  const waistCm = values.waistCm?.trim() ? Number(values.waistCm) : null
  const hasManualValues = values.bodySkipped !== 'yes' && (
    Number.isFinite(bodyFatPercent) || Number.isFinite(waistCm)
  )

  if (!hasManualValues) {
    if (!existing?.id) return
    const { data, error } = await client
      .from('body_composition_measurements')
      .delete()
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select('id')
    if (error) throw error
    if (!Array.isArray(data) || data.length !== 1) throw new Error('onboarding_body_delete_not_confirmed')
    return
  }

  const measuredAt = values.bodyReportDate
    ? `${values.bodyReportDate}T12:00:00.000Z`
    : new Date().toISOString()
  const measurement = {
    measured_at: measuredAt,
    body_fat_percent: Number.isFinite(bodyFatPercent) ? bodyFatPercent : null,
    waist_cm: Number.isFinite(waistCm) ? waistCm : null,
    notes: [marker],
  }
  if (existing?.id) {
    const { data, error } = await client
      .from('body_composition_measurements')
      .update(measurement)
      .eq('id', existing.id)
      .eq('user_id', userId)
      .select('id')
    if (error) throw error
    if (!Array.isArray(data) || data.length !== 1) throw new Error('onboarding_body_update_not_confirmed')
    return
  }
  const { error } = await client.from('body_composition_measurements').insert({
    user_id: userId,
    source_type: 'manual',
    extraction_status: 'not_requested',
    ...measurement,
  })
  if (error) throw error
}

export async function completeOnboarding(idempotencyKey: string = crypto.randomUUID()) {
  assertOnline()
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('account-data', {
    body: { action: 'complete-onboarding' },
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  if (error) throw error
  return onboardingCompletionSchema.parse(data).onboarding
}

const GENERATION_POLL_MS = 2_500
const GENERATION_POLLS = 60

/**
 * Starts the plan job once (POST), then follows it with status polls (GET, same key) while the
 * server generates in the background. A failed job comes back as the same error the POST gives.
 */
export async function requestPlanGeneration(locale: AppLocale, idempotencyKey: string = crypto.randomUUID()) {
  assertOnline()
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('generate-monthly-plan', {
    body: { locale: locale === 'fa' ? 'fa-IR' : 'en-US' },
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  if (error) throw error
  let parsed = generationResponseSchema.parse(data)
  for (let poll = 0; poll < GENERATION_POLLS && !isFinishedJob(parsed.job.status); poll += 1) {
    await new Promise((resolve) => window.setTimeout(resolve, GENERATION_POLL_MS))
    const status = await client.functions.invoke('generate-monthly-plan', {
      method: 'GET',
      headers: { 'Idempotency-Key': idempotencyKey },
    })
    if (status.error) throw status.error
    parsed = generationResponseSchema.parse(status.data)
  }
  if (!isFinishedJob(parsed.job.status)) throw new Error('plan_generation_still_processing')
  return parsed
}

function isFinishedJob(status: string) {
  return status === 'ready' || status === 'completed' || status === 'imported'
}

export async function createStarterPlan(idempotencyKey: string = crypto.randomUUID()) {
  assertOnline()
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('account-data', {
    body: { action: 'create-starter-plan' },
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  if (error) throw error
  return starterPlanResponseSchema.parse(data).starter_plan
}

export async function confirmBodyComposition(measurementId: string, idempotencyKey: string) {
  assertOnline()
  const client = requireSupabase()
  const { data, error } = await client.functions.invoke('account-data', {
    body: { action: 'confirm-body-composition', measurement_id: measurementId },
    headers: { 'Idempotency-Key': idempotencyKey },
  })
  if (error) throw error
  return bodyCompositionConfirmationSchema.parse(data).body_composition
}

export async function updateBodyCompositionValues(
  measurementId: string,
  values: Record<string, number | null>,
) {
  assertOnline()
  const client = requireSupabase()
  const { error } = await client
    .from('body_composition_measurements')
    .update(values)
    .eq('id', measurementId)
  if (error) throw error
}
