import { useState } from 'react'
import type { AppLocale } from '../../platform/i18n/catalog'
import { localize, type WorkoutExerciseDetail } from '../data/types'
import { formatDose } from '../lib/format'
import { Strokes } from '../ui/Strokes'
import { ExerciseGuide } from './ExerciseGuide'

/** A session as it is planned: a stroke per set, the dose, and how to do each move on request. */
export function ExerciseList({ exercises, locale }: { exercises: WorkoutExerciseDetail[]; locale: AppLocale }) {
  const fa = locale === 'fa'
  const [guideKey, setGuideKey] = useState('')
  return (
    <ol className="exercise-list">
      {exercises.map((exercise) => (
        <li key={exercise.key}>
          <Strokes items={Array.from({ length: Math.min(exercise.sets, 8) }, () => ({ state: 'next' as const, tall: true }))} size="sm" />
          <div>
            <h3>{localize(exercise.name, locale)}</h3>
            <p><bdi>{formatDose({ sets: exercise.sets, reps: exercise.reps, rest: exercise.restSeconds }, locale)}</bdi></p>
          </div>
          <button
            aria-expanded={guideKey === exercise.key}
            aria-label={fa ? `آموزش ${exercise.name.fa}` : `How to do ${exercise.name.en}`}
            className="text-button"
            onClick={() => setGuideKey((key) => key === exercise.key ? '' : exercise.key)}
            type="button"
          >
            {fa ? 'آموزش' : 'How to'}
          </button>
          {guideKey === exercise.key ? <div className="exercise-list__guide"><ExerciseGuide exercise={exercise} locale={locale} /></div> : null}
        </li>
      ))}
    </ol>
  )
}
