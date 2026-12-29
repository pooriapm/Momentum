import type {
  GenerationProfileSnapshot,
  PriorOutcomeSnapshot,
} from './generation-profile-snapshot.ts'
import { MEAL_CODES, type PlanBrief, type PlanBriefResult } from './plan-brief.ts'
import type { PlanCatalogSnapshot } from './plan-catalog.ts'
import { MONTHLY_PLAN_DAYS } from './plan-period.ts'
import { INTENSITIES, LEAN_SCHEMA_VERSION, WORKOUT_TYPES } from './plan-prompt.ts'
import {
  parseReps,
  type PlanIssue,
  resolveFoodId,
  validateAndBuildPlan,
  type ValidationContext,
} from './plan-validate.ts'
import { resolveExerciseId } from './exercise-selection.ts'

/**
 * The free path: Momentum computes the targets and the allowed foods and exercises, the user's own
 * AI arranges the month, and the file it writes comes back here. Nothing is sent to a provider by
 * Momentum. The returned file is untrusted input: it goes through the same validator, portion
 * scaling and contract checks as a plan made by Momentum's own model.
 *
 * Compared with the API prompt (plan-prompt.ts) this one is written for a chat window: one message
 * with everything in it, a short answer that free chat tiers don't cut off, and a file at the end.
 *
 * Bump OWN_AI_PROMPT_VERSION whenever the text or the file format changes.
 */
export const OWN_AI_PROMPT_VERSION = 'own-ai-prompt/1.0.0'
export const OWN_AI_FILE_NAME = 'momentum-plan.json'
export const MAX_ANSWER_CHARS = 400_000
const MAX_REPAIR_LINES = 25

type Locale = 'fa-IR' | 'en-US'

function slugOf(id: string): string {
  return id.replace(/^[a-z]+:/, '').replace(/@v\d+$/, '')
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return Boolean(value) && typeof value === 'object' && !Array.isArray(value)
}

const LEVEL_SETS = { beginner: 16, intermediate: 22, advanced: 26 } as const
const MAX_RECIPES = 14

const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']

/** The user's data, readable by a model and by the user: nothing here identifies them. */
function promptData(
  catalog: PlanCatalogSnapshot,
  brief: PlanBrief,
  avoid: readonly string[],
): Record<string, unknown> {
  const { training } = brief
  return {
    person: { ...brief.person, goal: brief.goal, country: brief.country, cuisine: brief.cuisine },
    daily_targets: brief.targets,
    diet: {
      ...brief.diet,
      ...(avoid.length ? { allergies_never_mention_in_recipes: avoid } : {}),
    },
    meals: { slots_in_order: brief.meals.slots, choices_per_meal: brief.meals.options },
    training: {
      level: training.level,
      location: training.location,
      focus: training.focus,
      session_minutes: training.session_min,
      max_total_sets_per_workout: LEVEL_SETS[training.level],
      injury: training.injury,
      injury_areas: training.injury_areas,
      day_0_is: WEEKDAYS[training.start_weekday] ?? null,
      train_days: training.train_days,
      light_days: training.light_days,
    },
    ...(brief.history ? { last_month: brief.history } : {}),
    // One list per meal slot: weaker models otherwise put a lunch food at dinner.
    ...Object.fromEntries(brief.meals.slots.map((slot) => [
      `${slot}_foods`,
      brief.foods.filter((row) => row[1].split(' ').includes(MEAL_CODES[slot]))
        .map(([id, , kcal, protein, ingredients]) => {
          const food = catalog.foods.get(resolveFoodId(catalog, id) ?? '')
          const name = food ? (brief.lang === 'fa-IR' ? food.name_fa : food.name_en) : id
          return [id, name, kcal, protein, ingredients]
        }),
    ])),
    exercises: brief.exercises,
  }
}

function formatRows(data: Record<string, unknown>): string {
  // One row per line: easy for a model to copy ids from, and cheap in tokens.
  const lines = Object.entries(data).map(([key, value]) => {
    const list = (key.endsWith('_foods') || key === 'exercises') && Array.isArray(value)
    return `  ${JSON.stringify(key)}: ${
      list
        ? `[\n${(value as unknown[]).map((row) => `    ${JSON.stringify(row)}`).join(',\n')}\n  ]`
        : JSON.stringify(value)
    }`
  })
  return `{\n${lines.join(',\n')}\n}`
}

const INTRO: Record<Locale, string> = {
  'fa-IR':
    'این پیام را Momentum برای هوش مصنوعی تو آماده کرده است. همه‌اش را یک‌جا بفرست و فایل جواب را در Momentum وارد کن.',
  'en-US':
    'Momentum prepared this message for your AI. Send all of it at once, then bring the file it makes back to Momentum.',
}

export function buildOwnAiPrompt(input: {
  catalog: PlanCatalogSnapshot
  brief: PlanBriefResult
  declaredAllergenIds: ReadonlySet<string>
  /** Local date of day 0 when the prompt was made; it comes back in the file. */
  startDate: string
}): string {
  const { brief } = input.brief
  const lang = brief.lang === 'fa-IR' ? 'Persian (Farsi)' : 'English'
  const training = brief.training
  const light = training.focus === 'walk' || training.focus === 'mobility'
  const slots = brief.meals.slots
  const foodLists = slots.map((slot) => `${slot}_foods`).join(', ')
  const perSlot = slots.map((slot) => {
    const available = brief.foods.filter((row) =>
      row[1].split(' ').includes(MEAL_CODES[slot])
    ).length
    return `${slot}: ${Math.min(available, Math.max(4, Math.min(6, available)))}`
  }).join(', ')
  const culture = brief.region === 'ir'
    ? 'Follow Iranian home cooking and habits: bread-based breakfasts, rice or stew at lunch, a lighter dinner.'
    : "Prefer what people in this person's country and cuisine actually eat day to day."
  const data = promptData(
    input.catalog,
    brief,
    [...input.declaredAllergenIds].map(slugOf),
  )

  return `${INTRO[brief.lang]}

# YOUR ROLE
You are an experienced strength coach and a sports nutrition planner working together. Build one ${MONTHLY_PLAN_DAYS}-day food and training plan for the person in DATA and return it as a file that the Momentum app can read. The person is an adult using a general-wellness app.

Momentum has already done the maths: daily targets are final, and the app sets every portion size after import. So choose and arrange; never write grams, calories, or macro numbers anywhere in your text.
Do not ask questions first. If the person adds wishes after this message, follow them as far as the rules allow.

# HOW TO WORK (silently)
1. Read the goal, targets, level, injuries, cooking limits, budget and last month's results.
2. Pick the foods, then rotate them over the month.
3. Design the training week, then its three progression blocks.
4. Fill days 0-${MONTHLY_PLAN_DAYS - 1}, then run the final check before you answer.

# FOOD
- Each slot has its own list in DATA: ${foodLists}. Rows are [food_id, name, kcal per serving, protein g per serving, ingredients].
- For a slot, main food and alternatives come only from that slot's own list. Copy food_id exactly. Never invent a food.
- A meal definition is one slot + one main food + up to ${
    Math.max(0, brief.meals.options - 1)
  } alternatives ("alts") from the same slot with similar kcal.
- Different main foods to define per slot: ${perSlot}. Rotate them so each slot uses at least 4 (or all, if fewer are listed) over the month, never the same main food more than 3 days in a row in a slot.
- Every day lists exactly one meal per slot, in this order: ${slots.join(', ')}.${
    slots.includes('lunch') && slots.includes('dinner')
      ? ' Lunch and dinner on a day are always different foods.'
      : ''
  }
- For each day, the kcal and protein of the chosen foods at one serving should add up close to daily_targets. For fat_loss and muscle_gain, prefer foods with more protein per kcal and spread protein over all meals.
- ${culture} Put diet.favorites in often. Respect diet.cooking and diet.budget: on busy days choose quick or portable foods, and reuse ingredients within a week.
- recipes: only for the lunch and dinner main foods you use, at most ${MAX_RECIPES}. 2-4 short steps each, using only that row's ingredients plus water, salt, pepper, herbs, spices and lemon juice.

# TRAINING
- exercises rows are [exercise_id, movement pattern, equipment, allowed substitutes]. Copy exercise_id exactly. "sub" is one of that row's substitutes, or null. The list already fits the person's equipment, level and injuries.
- ${
    training.train_days.length
      ? `Put a workout on every day in train_days (${training.train_days.join(', ')})${
        light ? '.' : ', and never a walk or mobility session on those days.'
      }`
      : 'There are no train_days: do not add strength or cardio workouts.'
  }${
    training.light_days.length
      ? ` On light_days (${
        training.light_days.join(', ')
      }) add an easy walk or mobility session (intensity low).`
      : ''
  } Every other day has "workout": null.
- "minutes" is within 10 of ${training.session_min}${
    light ? '' : ' (walk and mobility may be shorter)'
  }. Strength, full_body, crossfit and cardio workouts have 4-7 exercises, 2-5 sets each, rest 45-180 seconds, and at most ${
    LEVEL_SETS[training.level]
  } sets in total. Walk and mobility have 1-6 items, 1-3 sets, rest 0-60.
- Order: big compound lifts first, then accessories, core last. Over each week balance squat, hinge, push, pull and core, and give a muscle group about 48 hours before training it hard again.
- ${
    training.level === 'beginner' || training.injury
      ? 'Intensity is low or moderate only.'
      : 'Never put two high-intensity workouts on consecutive days.'
  }
- Progress in three blocks with their own workout definitions: days 0-13 learn the lifts; days 14-20 add 2 reps, or one set on the main lifts; days 21-29 hold or add slightly. Never raise weekly sets by more than 20%.
- reps is text: "10", "8-12", "30s" or "20min". Planks, holds and cardio use time.

# TEXT
- Write plan_name, summary, titles, notes, recipe steps and tips in ${lang}. Warm, plain, specific to this person.
- Notes say why or how in one short sentence. Use a day note about once a week, otherwise null.
- No diagnosis, medication, supplements, or promised results.

# FILE FORMAT
One JSON object with exactly these keys. Limits are in characters. <...> marks what you fill in.
{
  "schema_version": "${LEAN_SCHEMA_VERSION}",
  "start_date": "${input.startDate}",
  "plan_name": "<max 80>",
  "summary": "<max 300: the idea of this month for this person>",
  "meals": [{"id": "b1", "slot": "<slot>", "food": "<food_id>", "alts": ["<food_id>"], "note": "<max 120>" or null}],
  "workouts": [{"id": "w1a", "title": "<max 60>", "type": "<${
    WORKOUT_TYPES.join('|')
  }>", "minutes": ${training.session_min}, "intensity": "<${
    INTENSITIES.join('|')
  }>", "items": [{"ex": "<exercise_id>", "sets": 3, "reps": "8-12", "rest": 90, "sub": "<exercise_id>" or null}], "note": null}],
  "days": [{"d": 0, "meals": ["b1", "..."], "workout": "w1a" or null, "note": null}],
  "recipes": [{"food": "<food_id>", "prep_min": 10, "cook_min": 20, "steps": ["<max 160>"]}],
  "tips": {"restaurant": ["<1-3 tips for ordering out, max 140>"], "general": ["<0-3 habits: water, sleep, steps, max 140>"]}
}
- ids: lowercase letters, digits and dashes, max 12. Every id used in days must be defined above.
- days has all ${MONTHLY_PLAN_DAYS} entries, d from 0 to ${
    MONTHLY_PLAN_DAYS - 1
  }, written out in full. No "...", no comments, no trailing commas.
- Keep "start_date" exactly as given.

# FINAL CHECK
Fix anything that fails before you answer:
- ${MONTHLY_PLAN_DAYS} days, each with ${slots.length} meals in order; every exercise id is in DATA; every food, alternatives included, is in its own slot's list.
- A workout on every train_day and none on rest days; set totals within the limit.
- No gram or calorie numbers in any text; text is in ${lang}.
- The JSON parses.

# DATA
${formatRows(data)}

# YOUR ANSWER
If you can create files, make a downloadable file named ${OWN_AI_FILE_NAME} with the JSON and say nothing else. Otherwise answer with the whole JSON in one code block and no other text. Do not shorten it or stop halfway.
`
}

/** The message the user sends back to the same chat when the file needs changes. */
export function buildOwnAiRepairPrompt(issues: readonly PlanIssue[], locale: Locale): string {
  const details = [...new Set(issues.map((issue) => issue.detail))]
  const intro = locale === 'fa-IR'
    ? 'Momentum فایل را بررسی کرد و چند مورد باید اصلاح شود.'
    : 'Momentum checked the file and a few things need fixing.'
  return `${intro}

The app rejected ${OWN_AI_FILE_NAME}. Fix every point below, keep everything else the same, follow all the rules of my first message, and give me the complete corrected file again (all ${MONTHLY_PLAN_DAYS} days, same format).
${
    details.slice(0, MAX_REPAIR_LINES).map((detail) =>
      `- ${detail.replace(/the brief's/g, "DATA's")}`
    ).join('\n')
  }
${
    details.length > MAX_REPAIR_LINES
      ? '- Check the rest of the file for the same kinds of mistakes.\n'
      : ''
  }`
}

export type ParsedAnswer =
  | { ok: true; plan: Record<string, unknown> }
  | { ok: false; reason: 'empty' | 'no_json' | 'cut_off' | 'malformed' }

/** End index of the JSON object that starts at `start`; -1 if it never closes. */
function objectEnd(text: string, start: number): number {
  let depth = 0
  let inString = false
  for (let index = start; index < text.length; index += 1) {
    const char = text[index]
    if (inString) {
      if (char === '\\') index += 1
      else if (char === '"') inString = false
    } else if (char === '"') inString = true
    else if (char === '{' || char === '[') depth += 1
    else if (char === '}' || char === ']') {
      depth -= 1
      if (depth === 0) return index
    }
  }
  return -1
}

/** Removes trailing commas outside strings, the most common slip in hand-pasted model JSON. */
function withoutTrailingCommas(text: string): string {
  let output = ''
  let inString = false
  for (let index = 0; index < text.length; index += 1) {
    const char = text[index]!
    if (inString) {
      output += char
      if (char === '\\') output += text[++index] ?? ''
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    if (char === ',' && /^\s*[}\]]/.test(text.slice(index + 1, index + 200))) continue
    output += char
  }
  return output
}

/** Finds the plan in whatever the user brought: a file, a code block, or a whole chat answer. */
export function parseOwnAiAnswer(raw: string): ParsedAnswer {
  const text = raw.replace(/^\uFEFF/, '').replace(/[\u200E\u200F\u202A-\u202E\u2066-\u2069]/g, '')
    .replace(/\u00A0/g, ' ').trim()
  if (!text) return { ok: false, reason: 'empty' }
  const start = text.indexOf('{')
  if (start < 0) return { ok: false, reason: 'no_json' }
  let sawCutOff = false
  let sawObject = false
  // Try each top-level object in turn, so an example in the prose before the plan doesn't win.
  let from = start
  for (let attempt = 0; attempt < 10 && from >= 0; attempt += 1) {
    const end = objectEnd(text, from)
    if (end < 0) {
      sawCutOff = true
      break
    }
    const candidate = text.slice(from, end + 1)
    for (const json of [candidate, withoutTrailingCommas(candidate)]) {
      let value: unknown
      try {
        value = JSON.parse(json)
      } catch {
        continue
      }
      sawObject = true
      // Some tools wrap the answer: {"plan": {...}}.
      const plan = isRecord(value) && !Array.isArray(value.days)
        ? Object.values(value).find((item) => isRecord(item) && Array.isArray(item.days))
        : value
      if (isRecord(plan) && Array.isArray(plan.days)) return { ok: true, plan }
      break
    }
    from = text.indexOf('{', end + 1)
  }
  if (sawCutOff) return { ok: false, reason: 'cut_off' }
  return { ok: false, reason: sawObject ? 'no_json' : 'malformed' }
}

const NUMBER_WITH_UNIT =
  /[(（]?\s*(?:حدود|تقریبا|about|around|~|≈)?\s*[0-9۰-۹٠-٩]+(?:[.,٫][0-9۰-۹٠-٩]+)?(?:\s*[-–]\s*[0-9۰-۹٠-٩]+)?\s*(?:kcal|calories|cal\b|کیلوکالری|کالری|grams?\b|g\b|گرم)(?:\s*(?:protein|پروتیین|پروتئین))?\s*[)）]?/gi

/** Short, number-free text or null. The app adds the real amounts itself. */
function tidyText(value: unknown, max: number): string | null {
  if (typeof value !== 'string') return null
  let text = value.replace(NUMBER_WITH_UNIT, ' ').replace(/\s+/g, ' ').trim()
  if (text.length > max) {
    text = text.slice(0, max)
    const space = text.lastIndexOf(' ')
    if (space > max * 0.6) text = text.slice(0, space)
  }
  return text.replace(/[\s،,;:–-]+$/, '') || null
}

function tidyId(value: unknown): string | null {
  if (typeof value !== 'string' && typeof value !== 'number') return null
  const id = String(value).trim().toLowerCase().replace(/[_\s.]+/g, '-').replace(/[^a-z0-9-]/g, '')
    .replace(/^-+/, '').slice(0, 12)
  return id || null
}

function toNumber(value: unknown): number {
  if (typeof value === 'number') return value
  if (typeof value !== 'string') return Number.NaN
  const digits = value.replace(/[۰-۹]/g, (digit) => String('۰۱۲۳۴۵۶۷۸۹'.indexOf(digit)))
  const match = /\d+(?:\.\d+)?/.exec(digits)
  return match ? Number(match[0]) : Number.NaN
}

const DEFAULT_TIPS: Record<Locale, string> = {
  'fa-IR': 'بیرون از خانه غذای کبابی یا آب‌پز با سالاد سفارش بده و سس را جدا بخواه.',
  'en-US': 'Order grilled or steamed dishes with salad and ask for sauce on the side.',
}

/**
 * Fixes slips that have one safe answer, so the user isn't sent back to their AI for a long note
 * or a string where a number belongs. Every change is in the cautious direction (drop an
 * alternative, lower an intensity, remove sets). Anything that needs a real choice is left for the
 * validator, which reports it.
 */
export function tidyOwnAiPlan(
  plan: Record<string, unknown>,
  ctx: ValidationContext,
): { plan: Record<string, unknown>; fixes: number } {
  const { catalog, brief: { brief, allowedFoodIds, allowedExerciseIds } } = ctx
  let fixes = 0
  const list = (value: unknown) => (Array.isArray(value) ? value.filter(isRecord) : [])

  const fits = (ref: unknown, slot: unknown) => {
    const id = resolveFoodId(catalog, ref)
    return Boolean(
      id && allowedFoodIds.has(id) && catalog.foods.get(id)!.meal_types.includes(String(slot)),
    )
  }
  const meals = list(plan.meals).map((meal) => {
    let food = meal.food
    let alts = (Array.isArray(meal.alts) ? meal.alts : []).filter((alt) => fits(alt, meal.slot))
    if (!fits(food, meal.slot) && alts.length) {
      food = alts[0]
      alts = alts.slice(1)
      fixes += 1
    }
    return { id: tidyId(meal.id), slot: meal.slot, food, alts, note: tidyText(meal.note, 120) }
  })

  const { level, injury, session_min: session } = brief.training
  const workouts = list(plan.workouts).map((workout) => {
    const type = String(workout.type ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_')
    const light = type === 'walk' || type === 'mobility'
    let intensity = String(workout.intensity ?? '').trim().toLowerCase()
    if (intensity === 'medium') intensity = 'moderate'
    if (intensity === 'high' && (level === 'beginner' || injury || light)) {
      intensity = light ? 'low' : 'moderate'
      fixes += 1
    }
    const rawItems = list(workout.items)
    const known = rawItems.filter((item) => {
      const id = resolveExerciseId(catalog, item.ex)
      return Boolean(id && allowedExerciseIds.has(id))
    })
    // Drop an unusable exercise only while a full workout is left without it.
    const usable = known.length >= (light ? 1 : 3) ? known : rawItems
    fixes += rawItems.length - usable.length
    const items = usable.slice(0, light ? 6 : 8).map((item) => {
      const sub = resolveExerciseId(catalog, item.sub)
      const reps = typeof item.reps === 'number' ? String(item.reps) : item.reps
      return {
        ex: item.ex,
        sets: Math.round(toNumber(item.sets)),
        // "8 تا 12" and "8 to 12" are ranges too.
        reps: typeof reps === 'string' && !parseReps(reps)
          ? reps.replace(/\s*(?:تا|to)\s*/i, '-')
          : reps,
        rest: Math.round(toNumber(item.rest)),
        sub: sub && allowedExerciseIds.has(sub) ? item.sub : null,
      }
    })
    if (!light) {
      const cap = LEVEL_SETS[level]
      const sets = (value: number) => Math.min(5, Math.max(2, value))
      for (;;) {
        const total = items.reduce((sum, item) => sum + sets(item.sets), 0)
        const largest = items.reduce(
          (best, item) => sets(item.sets) >= sets(best.sets) ? item : best,
          items[0]!,
        )
        if (!items.length || !Number.isFinite(total) || total <= cap || sets(largest.sets) <= 2) {
          break
        }
        largest.sets = sets(largest.sets) - 1
        fixes += 1
      }
    }
    const minutes = Math.round(toNumber(workout.minutes))
    return {
      id: tidyId(workout.id),
      title: tidyText(workout.title, 60),
      type,
      minutes: Number.isFinite(minutes)
        ? light
          ? Math.min(120, Math.max(10, minutes))
          : Math.min(120, session + 15, Math.max(10, session - 15, minutes))
        : session,
      intensity,
      items,
      note: tidyText(workout.note, 120),
    }
  })

  const days = list(plan.days).map((day) => ({
    d: toNumber(day.d),
    meals: (Array.isArray(day.meals) ? day.meals : []).map(tidyId),
    workout: day.workout === null || day.workout === undefined ? null : tidyId(day.workout),
    note: tidyText(day.note, 120),
  }))

  const recipes = list(plan.recipes).flatMap((recipe) => {
    const steps = (Array.isArray(recipe.steps) ? recipe.steps : [])
      .map((step) => tidyText(step, 160)).filter(Boolean).slice(0, 5)
    if (!steps.length) return []
    const minutes = (value: unknown, max: number) =>
      Math.min(max, Math.max(0, Math.round(toNumber(value)) || 0))
    return [{
      food: recipe.food,
      prep_min: minutes(recipe.prep_min, 120),
      cook_min: minutes(recipe.cook_min, 240),
      steps,
    }]
  })

  const rawTips = isRecord(plan.tips) ? plan.tips : {}
  const tips = (value: unknown) =>
    (Array.isArray(value) ? value : []).map((tip) => tidyText(tip, 140)).filter(Boolean).slice(0, 3)
  const restaurant = tips(rawTips.restaurant)
  return {
    fixes,
    plan: {
      schema_version: LEAN_SCHEMA_VERSION,
      plan_name: tidyText(plan.plan_name, 80),
      summary: tidyText(plan.summary, 300),
      meals,
      workouts,
      days,
      recipes,
      tips: {
        restaurant: restaurant.length ? restaurant : [DEFAULT_TIPS[ctx.locale]],
        general: tips(rawTips.general),
      },
    },
  }
}

const DAY_MS = 86_400_000

/**
 * The prompt is often made one day and the file brought back on another. The plan starts on the
 * import date, so days shift to keep their weekday: training days stay on the user's own days. The
 * days that fall off the front come back as the matching weekdays at the end.
 */
export function alignDaysToImport(
  plan: Record<string, unknown>,
  promptDate: string,
  importDate: string,
): Record<string, unknown> {
  const elapsed = Math.round(
    (Date.parse(`${importDate}T00:00:00Z`) - Date.parse(`${promptDate}T00:00:00Z`)) / DAY_MS,
  )
  const shift = ((elapsed % 7) + 7) % 7
  if (!Number.isFinite(shift) || shift === 0 || !Array.isArray(plan.days)) return plan
  const byIndex = new Map(plan.days.filter(isRecord).map((day) => [Number(day.d), day]))
  // An incomplete month is reported by the validator exactly as the user's AI wrote it.
  if (byIndex.size !== MONTHLY_PLAN_DAYS) return plan
  return {
    ...plan,
    days: Array.from({ length: MONTHLY_PLAN_DAYS }, (_, d) => {
      const source = d + shift
      return { ...byIndex.get(source < MONTHLY_PLAN_DAYS ? source : source - 7), d }
    }),
  }
}

export type OwnAiPlanResult =
  | { ok: true; content: Record<string, unknown>; fixes: number }
  | {
    ok: false
    reason: Exclude<ParsedAnswer, { ok: true }>['reason'] | 'needs_changes' | 'outdated'
    /** Distinct problem groups, for the short summary on screen. */
    areas: Array<'food' | 'training' | 'days' | 'text'>
    issueCount: number
    repairPrompt: string | null
  }

function areaOf(issue: PlanIssue): 'food' | 'training' | 'days' | 'text' {
  if (/^days? |^days\b/.test(issue.detail)) return 'days'
  if (/workout|exercise|sub |training|intensity|rest |sets|substitute/.test(issue.code)) {
    return 'training'
  }
  if (/food|meal|alt|variety|lunch|calorie|protein|recipe|allergen/.test(issue.code)) return 'food'
  return 'text'
}

/** Untrusted answer in, stored-plan content or a ready-made correction message out. */
export function buildPlanFromOwnAi(
  raw: string,
  contextFor: (startDate: string) => ValidationContext,
  importDate: string,
  locale: Locale,
): OwnAiPlanResult {
  const parsed = parseOwnAiAnswer(raw)
  if (!parsed.ok) {
    const detail = parsed.reason === 'cut_off'
      ? 'The JSON stopped before the end. Give the complete file again; if it is too long, use fewer recipes and shorter notes, never fewer days.'
      : 'The file was not one valid JSON object with the keys from my first message.'
    return {
      ok: false,
      reason: parsed.reason,
      areas: [],
      issueCount: 1,
      repairPrompt: parsed.reason === 'empty' ? null : buildOwnAiRepairPrompt(
        [{ code: parsed.reason, category: 'schema', detail }],
        locale,
      ),
    }
  }
  // Check the file against the calendar it was written for, so a correction names the day numbers
  // the user's AI knows. A model that changed start_date gets a second chance with today's date.
  const written = promptDateOf(parsed.plan.start_date, importDate)
  let failed: PlanIssue[] | null = null
  for (const startDate of new Set([written ?? importDate, importDate])) {
    const ctx = contextFor(startDate)
    const tidy = tidyOwnAiPlan(parsed.plan, ctx)
    const built = validateAndBuildPlan(tidy.plan, ctx)
    if (!built.ok) {
      failed ??= built.issues
      continue
    }
    if (startDate === importDate) return { ok: true, content: built.content, fixes: tidy.fixes }
    const moved = validateAndBuildPlan(
      alignDaysToImport(tidy.plan, startDate, importDate),
      contextFor(importDate),
    )
    if (moved.ok) return { ok: true, content: moved.content, fixes: tidy.fixes }
    // Valid when written, but not from today (the profile's calendar moved): start over.
    return {
      ok: false,
      reason: 'outdated',
      areas: ['days'],
      issueCount: moved.issues.length,
      repairPrompt: null,
    }
  }
  const issues = failed ?? []
  return {
    ok: false,
    reason: 'needs_changes',
    areas: [...new Set(issues.map(areaOf))],
    issueCount: issues.length,
    repairPrompt: buildOwnAiRepairPrompt(issues, locale),
  }
}

/** The prompt's start date if it is believable: from two months ago up to tomorrow. */
function promptDateOf(value: unknown, importDate: string): string | null {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return null
  const age = (Date.parse(`${importDate}T00:00:00Z`) - Date.parse(`${value}T00:00:00Z`)) / DAY_MS
  return age >= -1 && age <= 62 ? value : null
}

/** An instant that falls on a calendar date in a time zone. */
export function instantOnDate(date: string, timeZone: string): Date {
  const format = new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  })
  const noon = new Date(`${date}T12:00:00Z`)
  for (const hours of [0, -12, 12]) {
    const instant = new Date(noon.getTime() + hours * 3_600_000)
    if (format.format(instant) === date) return instant
  }
  return noon
}

/** Last month in numbers, from the weekly progress series, so the next plan can build on it. */
export function priorOutcomesFromSeries(
  series: unknown,
  cycleIndex: number,
): PriorOutcomeSnapshot | null {
  const weeks = Array.isArray(series) ? series.filter(isRecord) : []
  if (weeks.length === 0) return null
  const total = (key: string) => weeks.reduce((sum, week) => sum + (Number(week[key]) || 0), 0)
  const pct = (done: number, planned: number) =>
    planned > 0 ? Math.round((100 * done) / planned) : null
  const energy = weeks.map((week) => Number(week.energy)).filter((value) => value > 0)
  const weights = weeks.map((week) => week.weight_kg).filter((value) => value !== null)
    .map(Number).filter((value) => value > 0)
  return {
    cycle_index: cycleIndex,
    adherence_workout_pct: pct(total('workouts_completed'), total('workouts_planned')),
    adherence_meal_pct: pct(total('meals_completed'), total('meals_planned')),
    // The series reports energy on a 0-10 scale; the brief uses 1-5.
    avg_energy: energy.length
      ? Math.round((energy.reduce((sum, value) => sum + value, 0) / energy.length) * 5) / 10
      : null,
    avg_sleep: null,
    avg_training_difficulty: null,
    weight_trend_kg: weights.length > 1
      ? Math.round((weights.at(-1)! - weights[0]!) * 10) / 10
      : null,
    next_cycle_note: null,
  }
}

export function withPriorOutcomes(
  snapshot: GenerationProfileSnapshot,
  prior: PriorOutcomeSnapshot | null,
): GenerationProfileSnapshot {
  return prior
    ? { ...snapshot, prior_outcomes: prior, cycle_index: prior.cycle_index + 1 }
    : { ...snapshot, cycle_index: 1 }
}
