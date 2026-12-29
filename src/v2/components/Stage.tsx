import type { ReactNode } from 'react'
import { Glass } from 'glisse'
import type { AppLocale } from '../../platform/i18n/catalog'
import type { LocalizedText } from '../data/types'
import { useExerciseLibrary } from '../data/use-exercise-library'
import { ExerciseVideo } from './ExerciseVideo'
import './stage.css'

interface StageProps {
  locale: AppLocale
  /** The first of these that the library knows is shown on the stage. */
  exercises: ReadonlyArray<{ exerciseId?: string | null; key?: string; name: LocalizedText }>
  /** Sits on the glass over the picture. */
  children: ReactNode
  className?: string
}

/**
 * The plaster studio where the exercise videos are filmed, as the one bright surface of a screen.
 * What to do next is written on a sheet of glass in front of it.
 */
export function Stage({ locale, exercises, children, className = '' }: StageProps) {
  const library = useExerciseLibrary()
  let match
  for (const exercise of exercises) {
    match = library.data?.find(exercise.exerciseId, [exercise.name.fa, exercise.name.en])
    if (match) break
  }
  const name = match ? (locale === 'fa' ? match.fa : match.en) : ''
  return (
    <section className={`stage ${className}`.trim()}>
      <div className="stage__scene">
        {match ? <ExerciseVideo className="stage__video" exerciseId={match.id} key={match.id} label={locale === 'fa' ? `نمایش حرکت ${name}` : `${name} demonstration`} /> : null}
      </div>
      <Glass className="stage__glass" variant="regular">{children}</Glass>
    </section>
  )
}
