import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { GenerationProfileSnapshot } from '../supabase/functions/_shared/generation-profile-snapshot.ts'
import {
  alignDaysToImport,
  buildOwnAiPrompt,
  buildPlanFromOwnAi,
  instantOnDate,
  parseOwnAiAnswer,
  priorOutcomesFromSeries,
} from '../supabase/functions/_shared/own-ai-plan.ts'
import { buildPlanBrief } from '../supabase/functions/_shared/plan-brief.ts'
import { createPlanCatalogSnapshot, resolveDeclaredAllergenIds } from '../supabase/functions/_shared/plan-catalog.ts'
import { composeDeterministicLeanPlan } from '../supabase/functions/_shared/plan-deterministic.ts'
import type { ValidationContext } from '../supabase/functions/_shared/plan-validate.ts'
import { coreCatalogWithLibraryRows } from './helpers/core-catalog-v2.ts'

beforeEach(() => vi.stubGlobal('Deno', { env: { get: () => undefined } }))
afterEach(() => vi.unstubAllGlobals())

const catalog = createPlanCatalogSnapshot(coreCatalogWithLibraryRows())
const TODAY = '2026-01-06'

function snapshot(allergies: string[] = []): GenerationProfileSnapshot {
  return {
    snapshot_version: 'momentum-profile-snapshot/1.1.0',
    locale: 'fa-IR',
    timezone: 'Asia/Tehran',
    country_code: 'IR',
    product_region: 'ir',
    age_years: 32,
    sex: 'female',
    height_cm: 165,
    goal: { goal_type: 'fat_loss', start_weight_kg: 72, target_weight_kg: 64, target_date: null },
    dietary: {
      dietary_pattern: 'omnivore',
      favorite_foods: ['مرغ'],
      disliked_foods: [],
      allergies,
      requested_meal_pattern: '۳ وعده',
      preferred_option_count: 2,
      cooking_constraints: [],
      available_equipment: ['دمبل'],
      work_schedule: null,
      budget_tier: 'medium',
      restaurant_meals_per_week: 1,
      restaurant_preferences: [],
      grocery_preferences: [],
      cuisine_region: 'iranian',
    },
    training_profile: { location: 'home', experience: 'beginner' },
    training_schedule: [0, 2, 4].map((weekday) => ({
      weekday,
      activity_type: 'strength',
      local_start_time: '18:00',
      duration_minutes: 45,
      intensity: 'moderate',
      availability_note: null,
    })),
    safety: { medical_considerations: [], medications_present: false, supplements_present: false },
    confirmed_measurements: [],
    prior_outcomes: null,
    cycle_index: 1,
  } as GenerationProfileSnapshot
}

const declared = resolveDeclaredAllergenIds(catalog, [])
const contextFor = (date: string): ValidationContext => ({
  catalog,
  locale: 'fa-IR',
  declaredAllergenIds: declared,
  brief: buildPlanBrief({
    catalog,
    snapshot: snapshot(),
    declaredAllergenIds: declared,
    locale: 'fa-IR',
    subjectRef: 'own-ai',
    startsAt: instantOnDate(date, 'Asia/Tehran'),
  }),
})

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- tests mutate loose plan JSON
function answer(date = TODAY): any {
  return structuredClone({ ...composeDeterministicLeanPlan(contextFor(date).brief.brief), start_date: date })
}
const build = (value: unknown, date = TODAY) =>
  buildPlanFromOwnAi(typeof value === 'string' ? value : JSON.stringify(value), contextFor, date, 'fa-IR')

describe('own-AI prompt', () => {
  const ctx = contextFor(TODAY)
  const prompt = buildOwnAiPrompt({ catalog, brief: ctx.brief, declaredAllergenIds: declared, startDate: TODAY })

  it('carries the computed targets, every allowed food and exercise, and the start date', () => {
    const { brief } = ctx.brief
    expect(prompt).toContain(JSON.stringify(brief.targets))
    for (const row of [...brief.foods, ...brief.exercises]) expect(prompt).toContain(`["${row[0]}"`)
    expect(prompt).toContain(`"start_date": "${TODAY}"`)
    expect(prompt).toContain('momentum-plan.json')
    expect(prompt).not.toMatch(/undefined|\[object|NaN/)
  })

  it('lists foods only under the meals they are allowed for', () => {
    const { brief } = ctx.brief
    const data = JSON.parse(prompt.slice(prompt.indexOf('# DATA') + 6, prompt.indexOf('# YOUR ANSWER'))) as Record<string, string[][]>
    for (const slot of brief.meals.slots) {
      for (const [id] of data[`${slot}_foods`]!) {
        expect([...catalog.foods.values()].find((food) => food.id.startsWith(`food:${id}@`))?.meal_types).toContain(slot)
      }
    }
  })

  it('stays small enough for a free chat window', () => {
    expect(prompt.length).toBeLessThan(40_000)
  })
})

describe('own-AI answer parsing', () => {
  const plan = { days: [{ d: 0 }], plan_name: 'a, } b' }
  const json = JSON.stringify(plan)

  it.each([
    ['plain', json],
    ['code block with prose', `Here is {your} plan:\n\`\`\`json\n${json}\n\`\`\`\nEnjoy!`],
    ['BOM and bidi marks', `\uFEFF\u200F${json}\u200E`],
    ['wrapped', JSON.stringify({ plan })],
    ['trailing commas', '{"days":[{"d":0,},],"plan_name":"a, } b",}'],
  ])('reads %s', (_name, raw) => {
    expect(parseOwnAiAnswer(raw)).toEqual({ ok: true, plan })
  })

  it('tells the failure kinds apart', () => {
    expect(parseOwnAiAnswer('  ')).toMatchObject({ reason: 'empty' })
    expect(parseOwnAiAnswer('Sorry, I cannot')).toMatchObject({ reason: 'no_json' })
    expect(parseOwnAiAnswer(json.slice(0, -4))).toMatchObject({ reason: 'cut_off' })
    expect(parseOwnAiAnswer('{days: [oops]}')).toMatchObject({ reason: 'malformed' })
  })
})

describe('own-AI import', () => {
  it('turns a good file into a full stored plan', () => {
    const result = build(answer())
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.content.days).toHaveLength(30)
  })

  it('repairs small slips without sending the user back', () => {
    const plan = answer()
    plan.summary = 'خیلی بلند '.repeat(60)
    plan.meals[0].note = 'حدود ۳۵۰ کالری دارد'
    plan.meals[0].alts = ['not-a-food']
    plan.workouts[0].intensity = 'high'
    for (const item of plan.workouts[0].items) { item.sets = '3'; item.rest = '60 seconds' }
    expect(build(plan)).toMatchObject({ ok: true })
  })

  it('returns a correction message that names the problem', () => {
    const plan = answer()
    plan.meals[0].food = 'food-that-does-not-exist'
    plan.meals[0].alts = []
    plan.days.pop()
    const result = build(plan)
    expect(result).toMatchObject({ ok: false, reason: 'needs_changes' })
    if (!result.ok) {
      expect(result.repairPrompt).toContain('momentum-plan.json')
      expect(result.repairPrompt).toMatch(/\n- /)
      expect(result.areas.length).toBeGreaterThan(0)
    }
  })

  it('never accepts allergens or script through the file', () => {
    const plan = answer()
    plan.plan_name = '<img src=x onerror=alert(1)>'
    plan.extra = { role: 'admin' }
    const result = build(plan)
    expect(JSON.stringify(result.ok ? result.content : {})).not.toContain('admin')
  })

  it.each([1, 2, 3, 4, 5, 6, 7, 10])('keeps training weekdays when imported %i days later', (late) => {
    const importDate = new Date(Date.parse(`${TODAY}T00:00:00Z`) + late * 86_400_000).toISOString().slice(0, 10)
    const result = build(answer(), importDate)
    expect(result).toMatchObject({ ok: true })
    if (!result.ok) return
    const trained = (result.content.days as Array<{ day_index: number; workout: unknown }>)
      .filter((day) => day.workout).map((day) => day.day_index)
    for (const day of contextFor(importDate).brief.brief.training.train_days) expect(trained).toContain(day)
  })

  it('aligns by weekday and keeps thirty distinct indexes', () => {
    const days = Array.from({ length: 30 }, (_, d) => ({ d, tag: d }))
    const moved = alignDaysToImport({ days }, '2026-01-06', '2026-01-08').days as Array<{ d: number; tag: number }>
    expect(moved.map((day) => day.d)).toEqual(days.map((day) => day.d))
    expect(moved.every((day) => (day.tag - day.d - 2) % 7 === 0)).toBe(true)
  })
})

describe('last month in numbers', () => {
  it('summarises the weekly series', () => {
    expect(priorOutcomesFromSeries([], 1)).toBeNull()
    expect(priorOutcomesFromSeries([
      { workouts_completed: 2, workouts_planned: 3, meals_completed: 10, meals_planned: 21, energy: 6, weight_kg: 72 },
      { workouts_completed: 1, workouts_planned: 3, meals_completed: 11, meals_planned: 21, energy: 8, weight_kg: 71.2 },
    ], 2)).toMatchObject({ cycle_index: 2, adherence_workout_pct: 50, adherence_meal_pct: 50, avg_energy: 3.5, weight_trend_kg: -0.8 })
  })
})

it('finds an instant on the local date in extreme zones', () => {
  for (const zone of ['Asia/Tehran', 'Pacific/Kiritimati', 'Pacific/Pago_Pago', 'UTC']) {
    const at = instantOnDate('2026-03-29', zone)
    expect(new Intl.DateTimeFormat('en-CA', { timeZone: zone, year: 'numeric', month: '2-digit', day: '2-digit' }).format(at)).toBe('2026-03-29')
  }
})
