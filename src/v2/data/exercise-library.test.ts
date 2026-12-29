import { existsSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
import english from './exercise-guide-en.json'
import { ExerciseIndex, loadExerciseLibrary, loadExerciseVideo, normalizeExerciseName, type ExerciseLibraryData } from './exercise-library'

const library: ExerciseLibraryData = {
  version: 1,
  categories: { kettlebell: 'کتل‌بل' },
  exercises: [
    { id: 'goblet-squat', fa: 'اسکات گابلت', en: 'Goblet squat', cat: 'kettlebell', muscles: 'ران، باسن', steps: ['الف'], eq: [], aka: ['گابلت اسکات'], tip: null },
    { id: 'lat-pulldown', fa: 'زیربغل سیم‌کش نشسته', en: 'Lat pulldown', cat: 'machine', muscles: 'زیربغل', steps: ['ب'], eq: [], aka: [], tip: null },
  ],
}

describe('exercise library lookup', () => {
  const index = new ExerciseIndex(library)

  it('finds a catalog exercise by its slug', () => {
    expect(index.find('exercise:goblet-squat@v2', [])?.id).toBe('goblet-squat')
  })

  it('finds plan names written differently, in either language', () => {
    expect(index.find(undefined, ['كتل بل گابلت اسکات'])?.id).toBe('goblet-squat')
    expect(index.find(undefined, ['زیر بغل سیم کش'])?.id).toBe('lat-pulldown')
    expect(index.find('exercise:unknown@v2', ['', 'Goblet Squat'])?.id).toBe('goblet-squat')
    expect(index.find(undefined, ['پرس سینه'])).toBeUndefined()
  })

  it('normalizes Arabic letters, digits and half-spaces', () => {
    expect(normalizeExerciseName('سیم‌کش ۱۲ ي')).toBe('سیمکش12ی')
    expect(normalizeExerciseName('سوئینگ')).toBe(normalizeExerciseName('سویینگ'))
  })

  it('ships the same exercises in both languages', async () => {
    const { data } = await loadExerciseLibrary()
    expect(data.exercises.map((exercise) => exercise.id).sort()).toEqual(Object.keys(english).sort())
    expect(data.exercises.every((exercise) => exercise.muscles && exercise.steps.length)).toBe(true)
  })

  it('has English text for every guide', () => {
    const guides = Object.values(english as Record<string, { muscles: string; steps: string[] }>)
    expect(guides.length).toBeGreaterThan(300)
    expect(guides.every((guide) => guide.muscles && guide.steps.length && guide.steps.every(Boolean))).toBe(true)
  })
})

describe('exercise videos', () => {
  afterEach(() => vi.unstubAllGlobals())

  it('has a video for every guide', () => {
    expect(Object.keys(english).filter((id) => !existsSync(`public/exercise-video/v1/${id}.mp4`))).toEqual([])
  })

  it('loads the video of an exercise', async () => {
    const fetchMock = vi.fn(async () => new Response('video', { headers: { 'content-type': 'video/mp4' } }))
    vi.stubGlobal('fetch', fetchMock)
    expect((await loadExerciseVideo('goblet-squat')).size).toBe(5)
    expect(fetchMock).toHaveBeenCalledWith('/exercise-video/v1/goblet-squat.mp4')
  })

  it('refuses the app page served for a missing video, and unsafe ids', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('<html>', { headers: { 'content-type': 'text/html' } })))
    await expect(loadExerciseVideo('goblet-squat')).rejects.toThrow('exercise video')
    await expect(loadExerciseVideo('../secret')).rejects.toThrow('bad exercise id')
  })
})
