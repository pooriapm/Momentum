import { describe, expect, it } from 'vitest'
import { equipmentName, exerciseReps } from './exercise-text'

describe('exercise text from a saved plan', () => {
  it('names equipment instead of showing catalogue ids', () => {
    expect(equipmentName('equipment:yoga-mat@v2')).toEqual({ fa: 'مت یوگا', en: 'Yoga mat' })
    expect(equipmentName('equipment:new-thing@v3').en).toBe('new thing')
    expect(equipmentName('Dumbbell').en).toBe('Dumbbell')
  })

  it('shows how long timed work lasts', () => {
    expect(exerciseReps({ reps: '1', intensity_note: '30 s' })).toBe('30 s')
    expect(exerciseReps({ reps: '1', intensity_note: '20 دقیقه' })).toBe('20 دقیقه')
    expect(exerciseReps({ reps: '10', intensity_note: null })).toBe('10')
    expect(exerciseReps({ reps: '1', intensity_note: 'Heavy' })).toBe('1')
  })
})
