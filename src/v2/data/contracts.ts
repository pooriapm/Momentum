import { z } from 'zod'

const nullableNumber = z.number().finite().nullable()
const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const nutritionApiSchema = z.object({
  calories: z.number().finite().nonnegative().max(10_000),
  protein_g: z.number().finite().nonnegative().max(1_000),
  carbs_g: z.number().finite().nonnegative().max(1_000),
  fat_g: z.number().finite().nonnegative().max(1_000),
  fiber_g: z.number().finite().nonnegative().max(200),
  confidence: z.enum(['low', 'medium', 'high']),
  source: z.enum(['model_estimate', 'catalog_reference', 'food_label', 'verified_database', 'user_provided']),
})
const targetApiSchema = z.object({
  calories: z.number().positive().max(10_000),
  protein_g: z.number().nonnegative().max(1_000),
  carbs_g: z.number().nonnegative().max(1_000),
  fat_g: z.number().nonnegative().max(1_000),
  fiber_g: z.number().nonnegative().max(200),
  water_ml: z.number().nonnegative().max(20_000),
})
const ingredientApiSchema = z.object({
  ingredient_id: z.string().optional(),
  name: z.string().min(1).max(160),
  amount: z.number().nonnegative().max(100_000),
  unit: z.string().min(1).max(30),
  note: z.string().max(240).nullable(),
})
const recipeApiSchema = z.object({
  prep_minutes: z.number().int().nonnegative().max(240),
  cook_minutes: z.number().int().nonnegative().max(480),
  steps: z.array(z.string().min(1).max(500)).min(1).max(12),
}).nullable()

const dashboardPlanDaySchema = z.object({
  local_date: isoDate,
  day_index: z.number().int().min(0).max(29),
  title: z.string().nullable(),
  training_type: z.string(),
  target_strategy: z.object({ mode: z.string(), rationale: z.string() }).nullable(),
  targets: targetApiSchema,
  workout: z.object({
    title: z.string().min(1),
    duration_minutes: z.number().int().positive().max(300),
    intensity: z.enum(['low', 'moderate', 'high']),
    warmup: z.array(z.string()),
    exercises: z.array(z.object({
      exercise_id: z.string().optional(),
      exercise_key: z.string(),
      name: z.string(),
      sets: z.number().int().positive(),
      reps: z.string(),
      rest_seconds: z.number().int().nonnegative(),
      equipment: z.array(z.string()),
      equipment_ids: z.array(z.string()).optional(),
      intensity_note: z.string().nullable(),
      substitution: z.string().nullable(),
      substitution_exercise_id: z.string().nullable().optional(),
    })),
    cooldown: z.array(z.string()),
    safety_note: z.string().nullable(),
  }).nullable(),
  meals: z.array(z.object({
    slot_key: z.string(),
    type: z.string(),
    title: z.string(),
    scheduled_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(),
    default_option_key: z.string(),
    selected_option_key: z.string().nullable(),
    completion_status: z.enum(['planned', 'completed', 'skipped']),
    completed_at: z.string().nullable(),
    options: z.array(z.object({
      food_id: z.string().optional(),
      option_key: z.string(),
      title: z.string(),
      ingredients: z.array(ingredientApiSchema),
      nutrition: nutritionApiSchema,
      recipe: recipeApiSchema,
      portable: z.boolean(),
      warnings: z.array(z.string()),
    })).min(1),
  })).min(1),
})

export const planHistoryItemSchema = z.object({
  id: z.string().uuid(),
  cycle: z.number().int().positive().max(120),
  valid_from: isoDate,
  valid_to: isoDate,
  ready_at: z.string().nullable(),
  active: z.boolean(),
  locale: z.enum(['fa-IR', 'en-US']),
  catalog_release: z.string().min(1).max(80).nullable(),
  source: z.string().min(1).max(80),
  schema_version: z.string().min(1).max(40),
  changes: z.array(z.object({
    label: z.string().min(1).max(160),
    detail: z.string().min(1).max(240),
  })).min(1).max(8),
})

const restaurantGuideItemSchema = z.object({
  title: z.string().min(1).max(160),
  order_instructions: z.array(z.string().min(1).max(300)).min(1).max(8),
  estimated_nutrition: z.object({
    calories: z.number().finite().nonnegative(),
    protein_g: z.number().finite().nonnegative(),
    carbs_g: z.number().finite().nonnegative(),
    fat_g: z.number().finite().nonnegative(),
  }).passthrough(),
})

export const dashboardPlanSchema = z.object({
  id: z.string().uuid(),
  version_id: z.string().uuid(),
  schema_version: z.string(),
  content_locale: z.enum(['fa-IR', 'en-US']),
  name: z.string().min(1),
  valid_from: isoDate,
  valid_to: isoDate,
  locale: z.enum(['fa-IR', 'en-US']),
  summary: z.string().nullable(),
  grocery_list: z.array(z.object({
    category: z.string().min(1),
    items: z.array(ingredientApiSchema),
  })),
  health_safety_notes: z.array(z.object({
    category: z.string(),
    level: z.string(),
    note: z.string(),
  })),
  day: dashboardPlanDaySchema,
  days: z.array(dashboardPlanDaySchema).length(30).superRefine((days, context) => {
    days.forEach((day, index) => {
      if (day.day_index !== index) {
        context.addIssue({
          code: 'custom',
          message: 'Monthly plan days must be ordered with indexes 0 through 29.',
          path: [index, 'day_index'],
        })
      }
    })
  }),
  history: z.array(planHistoryItemSchema).max(24).optional(),
  restaurant_guide: z.array(restaurantGuideItemSchema).max(8).default([]),
})

const checkinSchema = z.object({
  local_date: isoDate,
  weight_kg: nullableNumber,
  waist_cm: nullableNumber,
  sleep_minutes: z.number().int().nonnegative().nullable(),
  hunger_score: z.number().min(1).max(5).nullable(),
  mood_score: z.number().min(1).max(5).nullable(),
  energy_score: z.number().min(1).max(5).nullable(),
  recovery_score: z.number().int().min(1).max(5).nullable().optional(),
  water_ml: z.number().int().nonnegative().nullable(),
  steps: z.number().int().nonnegative().nullable(),
  adherence_percent: z.number().min(0).max(100).nullable(),
  safety_level: z.enum(['normal', 'caution', 'urgent']).optional(),
})

const progressSeriesPointSchema = z.object({
  week: z.number().int().min(1).max(5),
  week_start: isoDate,
  week_end: isoDate,
  workouts_completed: z.number().int().nonnegative(),
  workouts_planned: z.number().int().nonnegative(),
  meals_completed: z.number().int().nonnegative(),
  meals_planned: z.number().int().nonnegative(),
  energy: z.number().finite().min(0).max(10),
  adherence: z.number().int().min(0).max(100),
  partial: z.boolean(),
  weight_kg: z.number().positive().nullable().optional(),
})

export const dashboardResponseSchema = z.object({
  dashboard: z.object({
    local_date: isoDate,
    profile: z.object({
      display_name: z.string(),
      date_of_birth: isoDate.nullable(),
      sex: z.string().nullable(),
      height_cm: nullableNumber,
      locale: z.enum(['fa-IR', 'en-US']),
      timezone: z.string(),
      country_code: z.string().length(2).nullable(),
      pricing_market: z.enum(['ir', 'global']),
      product_region: z.enum(['ir', 'intl']).optional(),
      unit_system: z.enum(['auto', 'metric', 'us_customary']),
      onboarding_status: z.string(),
      automation_block_reason: z.string().nullable(),
      plan_source_preference: z.enum(['external', 'momentum']).default('momentum'),
      email_confirmed: z.boolean().optional(),
      payment_method_status: z.enum(['not_collected', 'pending', 'stub_recorded']).optional(),
      consent_versions: z.object({
        terms: z.string().nullable(),
        privacy: z.string().nullable(),
        health: z.string().nullable(),
      }).optional(),
      health_data_consent_at: z.string().nullable().optional(),
    }),
    active_goal: z.object({
      id: z.string().uuid(),
      goal_type: z.string(),
      custom_goal: z.string().nullable(),
      start_weight_kg: z.number().positive(),
      target_weight_kg: z.number().positive(),
      journey_start_date: isoDate,
      target_date: isoDate,
      status: z.string(),
    }).nullable(),
    checkin: checkinSchema.nullable(),
    water_today: z.object({ local_date: isoDate, water_ml: z.number().int().nonnegative() }).nullable().optional(),
    recent_checkins: z.array(checkinSchema).max(31),
    latest_body_weight: z.object({
      id: z.string().uuid(),
      measured_at: z.string(),
      weight_kg: z.number().positive(),
      extraction_status: z.string(),
    }).nullable(),
    entitlement_usage: z.object({
      entitlement: z.object({
        id: z.string().uuid(), source: z.string(), status: z.string(), period_start: z.string(), period_end: z.string(),
      }),
      plan_generation: z.object({ used: z.number(), limit: z.number(), remaining: z.number() }),
    }).nullable(),
    ai_access: z.object({
      plan: z.object({
        state: z.enum(['ready', 'pending_verification', 'disabled', 'safety_blocked']),
        reason: z.string(),
      }),
    }),
    plan: dashboardPlanSchema.nullable(),
    plan_history: z.array(planHistoryItemSchema).max(24).default([]),
    progress_series: z.array(progressSeriesPointSchema).max(5).default([]),
  }),
})

export const onboardingCompletionSchema = z.object({
  onboarding: z.object({
    status: z.enum(['complete', 'automation_blocked']),
    automation_block_reason: z.string().nullable(),
    goal_id: z.string().uuid(),
    country_code: z.string().length(2),
    product_region: z.enum(['ir', 'intl']).optional(),
    consent_versions: z.object({
      terms: z.string(),
      privacy: z.string(),
      health: z.string(),
    }).optional(),
  }),
})

export const generationResponseSchema = z.union([
  z.object({
    job: z.object({ id: z.string().uuid(), status: z.string() }),
    plan: z.unknown().optional(),
    idempotent_replay: z.boolean().optional(),
  }),
  z.object({
    job: z.object({
      id: z.string().uuid().optional(),
      status: z.literal('in_progress'),
    }),
    idempotent_replay: z.literal(true),
  }),
])

export const ownAiPromptResponseSchema = z.object({
  own_ai_prompt: z.object({
    version: z.string(),
    file_name: z.string(),
    prompt: z.string().min(1),
    targets: z.object({
      calories: z.number(),
      protein_g: z.number(),
      training_days_per_week: z.number(),
      meals_per_day: z.number(),
    }),
  }),
})

export const ownAiImportResponseSchema = z.object({
  own_ai_import: z.discriminatedUnion('status', [
    z.object({
      status: z.literal('imported'),
      plan_id: z.string().uuid(),
      plan_version_id: z.string().uuid(),
      auto_fixes: z.number(),
    }),
    z.object({
      status: z.literal('needs_changes'),
      reason: z.enum(['empty', 'no_json', 'cut_off', 'malformed', 'needs_changes', 'outdated']),
      areas: z.array(z.enum(['food', 'training', 'days', 'text'])),
      issue_count: z.number(),
      repair_prompt: z.string().nullable(),
    }),
  ]),
})

export const starterPlanResponseSchema = z.object({
  starter_plan: z.object({
    activation_id: z.string().uuid(),
    plan_id: z.string().uuid(),
    plan_version_id: z.string().uuid(),
    activated_at: z.string(),
    idempotent_replay: z.boolean().optional(),
  }),
})

export const bodyCompositionConfirmationSchema = z.object({
  body_composition: z.object({
    id: z.string().uuid(),
    extraction_status: z.literal('confirmed'),
  }).passthrough(),
})

const exportPayloadSchema = z.object({
  schema_version: z.literal('momentum-account-export-v1'),
  generated_at: z.string(),
  account: z.object({ id: z.string().uuid(), email: z.string().email().nullable() }),
  data: z.record(z.string(), z.array(z.unknown())),
  private_files: z.array(z.object({
    path: z.string().min(1),
    signed_url: z.string().url(),
    expires_in_seconds: z.number().int().positive().max(3600),
  })).default([]),
  note: z.string(),
}).passthrough()

export const exportRequestSchema = z.object({
  id: z.string().uuid(),
  status: z.enum(['pending', 'ready', 'expired', 'failed']),
  requested_at: z.string(),
  ready_at: z.string().nullable(),
  expires_at: z.string().nullable(),
  error_code: z.string().nullable().optional(),
})

export const accountExportResponseSchema = z.object({
  export_request: exportRequestSchema,
  export: exportPayloadSchema.nullable().optional(),
})

export const accountExportStatusResponseSchema = z.object({
  export_request: exportRequestSchema.nullable(),
  export: exportPayloadSchema.nullable().optional(),
})

export const deletionRequestSchema = z.object({
  id: z.string().uuid().optional(),
  status: z.enum(['pending', 'completed', 'failed']),
  requested_at: z.string().optional(),
  confirmed_at: z.string().nullable().optional(),
  completed_at: z.string().nullable().optional(),
  sessions_revoked_at: z.string().nullable().optional(),
  error_code: z.string().nullable().optional(),
})

export const accountDeleteResponseSchema = z.object({
  deleted: z.literal(true),
  deletion_request: deletionRequestSchema.optional(),
})

export const accountDeletionStatusResponseSchema = z.object({
  deletion_request: deletionRequestSchema.nullable(),
})

export type DashboardResponse = z.infer<typeof dashboardResponseSchema>
export type AccountExportResponse = z.infer<typeof accountExportResponseSchema>
export type ExportRequest = z.infer<typeof exportRequestSchema>
