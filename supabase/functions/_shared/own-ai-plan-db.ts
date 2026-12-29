import type { SupabaseClient } from '@supabase/supabase-js'
import { assertCatalogGenerationGate } from './catalog-gate.ts'
import { assertCurrentConsents } from './consent.ts'
import { canonicalJson, sha256 } from './crypto.ts'
import { HttpError } from './http.ts'
import { createSupabaseGenerationStore } from './monthly-generation-db.ts'
import {
  buildOwnAiPrompt,
  buildPlanFromOwnAi,
  instantOnDate,
  MAX_ANSWER_CHARS,
  OWN_AI_FILE_NAME,
  OWN_AI_PROMPT_VERSION,
  priorOutcomesFromSeries,
  withPriorOutcomes,
} from './own-ai-plan.ts'
import { buildPlanBrief } from './plan-brief.ts'
import { resolveDeclaredAllergenIds } from './plan-catalog.ts'
import { MONTHLY_PLAN_DAYS } from './plan-period.ts'
import { PLAN_SCHEMA_VERSION } from './plan-provider.ts'
import type { ValidationContext } from './plan-validate.ts'

function localDate(timeZone: string, at = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(at)
}

function addDays(value: string, days: number): string {
  return new Date(Date.parse(`${value}T00:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10)
}

/** The user's most recent plan in numbers; null for a first plan. */
async function loadPriorOutcomes(admin: SupabaseClient, userId: string, today: string) {
  const { data: plans, error } = await admin.from('plans').select('valid_from,valid_to')
    .eq('user_id', userId).eq('status', 'active').lte('valid_from', today)
    .order('valid_from', { ascending: false }).limit(1)
  if (error) {
    throw new HttpError(503, 'profile_context_unavailable', 'Your last plan could not be loaded.')
  }
  const { count, error: countError } = await admin.from('plans')
    .select('id', { count: 'exact', head: true }).eq('user_id', userId)
  if (countError) {
    throw new HttpError(503, 'profile_context_unavailable', 'Your last plan could not be loaded.')
  }
  const last = plans?.[0]
  if (!last) return null
  const asOf = String(last.valid_to) < today ? String(last.valid_to) : today
  const series = await admin.rpc('get_progress_series', { p_user_id: userId, p_as_of: asOf })
  // Last month only improves the prompt; without it the user still gets a plan.
  if (series.error) return null
  return priorOutcomesFromSeries(series.data, Math.max(1, count ?? 1))
}

async function loadOwnAiContext(admin: SupabaseClient, userId: string) {
  const store = createSupabaseGenerationStore(admin)
  const profile = await store.loadProfile(userId)
  if (profile.onboardingStatus === 'automation_blocked' || profile.automationBlockReason) {
    throw new HttpError(403, 'SAFETY_BLOCKED', 'Planning is blocked for safety review.')
  }
  if (profile.onboardingStatus !== 'complete') {
    throw new HttpError(409, 'onboarding_incomplete', 'Complete onboarding before making a plan.')
  }
  await assertCurrentConsents({
    terms_accepted_at: profile.termsAcceptedAt,
    terms_version: profile.termsVersion,
    privacy_accepted_at: profile.privacyAcceptedAt,
    privacy_version: profile.privacyVersion,
    health_data_consent_at: profile.healthDataConsentAt,
    health_consent_version: profile.healthConsentVersion,
  }, admin)
  const today = localDate(profile.timezone)
  const [catalog, prior] = await Promise.all([
    store.loadCatalog(),
    loadPriorOutcomes(admin, userId, today),
  ])
  assertCatalogGenerationGate(catalog)
  const snapshot = withPriorOutcomes(profile.snapshot, prior)
  const declaredAllergenIds = resolveDeclaredAllergenIds(catalog, profile.allergies)
  const contextFor = (startDate: string): ValidationContext => ({
    catalog,
    locale: profile.locale,
    declaredAllergenIds,
    brief: buildPlanBrief({
      catalog,
      snapshot,
      declaredAllergenIds,
      locale: profile.locale,
      // The export never carries a reference to the account.
      subjectRef: 'own-ai',
      startsAt: instantOnDate(startDate, profile.timezone),
    }),
  })
  return { profile, today, catalog, declaredAllergenIds, contextFor }
}

export async function createOwnAiPrompt(admin: SupabaseClient, userId: string) {
  const { today, catalog, declaredAllergenIds, contextFor } = await loadOwnAiContext(admin, userId)
  const { brief } = contextFor(today)
  return {
    version: OWN_AI_PROMPT_VERSION,
    file_name: OWN_AI_FILE_NAME,
    prompt: buildOwnAiPrompt({ catalog, brief, declaredAllergenIds, startDate: today }),
    targets: {
      calories: brief.targets.calories,
      protein_g: brief.targets.protein_g,
      training_days_per_week: brief.brief.training.days_per_week,
      meals_per_day: brief.brief.meals.slots.length,
    },
  }
}

export async function importOwnAiPlan(
  admin: SupabaseClient,
  userId: string,
  answer: unknown,
  idempotencyKey: string,
) {
  if (typeof answer !== 'string' || answer.length > MAX_ANSWER_CHARS) {
    throw new HttpError(400, 'invalid_own_ai_answer', 'Send the plan file as text.')
  }
  const { profile, today, catalog, contextFor } = await loadOwnAiContext(admin, userId)
  const result = buildPlanFromOwnAi(answer, contextFor, today, profile.locale)
  if (!result.ok) {
    return {
      status: 'needs_changes',
      reason: result.reason,
      areas: result.areas,
      issue_count: result.issueCount,
      repair_prompt: result.repairPrompt,
    }
  }
  const { data, error } = await admin.rpc('persist_external_plan', {
    p_user_id: userId,
    p_idempotency_key: idempotencyKey,
    p_goal_id: profile.goalId,
    p_plan_name: String(result.content.plan_name),
    p_valid_from: today,
    p_valid_to: addDays(today, MONTHLY_PLAN_DAYS - 1),
    p_locale: profile.locale,
    p_schema_version: PLAN_SCHEMA_VERSION,
    p_catalog_release: catalog.releaseId,
    p_source_kind: 'external_ai',
    p_content: result.content,
    p_content_sha256: await sha256(canonicalJson(result.content)),
    p_prompt_version: OWN_AI_PROMPT_VERSION,
  })
  if (error) {
    if (error.message.includes('idempotency_key_reused')) {
      throw new HttpError(409, 'idempotency_key_reused', 'This request was used for another plan.')
    }
    throw new HttpError(503, 'own_ai_plan_not_saved', 'The plan is valid but was not saved.')
  }
  return {
    status: 'imported',
    plan_id: (data as { plan_id: string }).plan_id,
    plan_version_id: (data as { plan_version_id: string }).plan_version_id,
    auto_fixes: result.fixes,
  }
}
