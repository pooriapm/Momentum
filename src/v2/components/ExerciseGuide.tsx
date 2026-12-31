import { useQuery } from '@tanstack/react-query'
import type { AppLocale } from '../../platform/i18n/catalog'
import {
  loadEnglishGuides,
  type LibraryExercise,
} from '../data/exercise-library'
import type { WorkoutExerciseDetail } from '../data/types'
import { useExerciseLibrary } from '../data/use-exercise-library'
import { formatNumber } from '../lib/format'
import { Button } from '../ui/primitives'
import { ExerciseVideo } from './ExerciseVideo'
import './ExerciseGuide.css'

/** How to do one exercise: the looping video, the steps and a safety tip. */
export function ExerciseGuide({ exercise, locale, hideVideo = false }: {
  exercise: WorkoutExerciseDetail
  locale: AppLocale
  /** The film already plays beside it. */
  hideVideo?: boolean
}) {
  const fa = locale === 'fa'
  const library = useExerciseLibrary()
  const english = useQuery({ queryKey: ['exercise-guide-en'], queryFn: loadEnglishGuides, enabled: !fa, staleTime: Infinity, gcTime: Infinity })
  const match: LibraryExercise | undefined = library.data?.find(exercise.exerciseId, [exercise.name.fa, exercise.name.en])

  if (library.isPending || (!fa && english.isPending)) {
    return <div aria-busy="true" className="exercise-guide exercise-guide--loading">{fa ? 'در حال آوردن راهنما…' : 'Loading the guide…'}</div>
  }
  if (library.isError || english.isError) {
    return (
      <div className="exercise-guide" role="alert">
        {fa ? 'راهنما بارگیری نشد. اتصال را بررسی کن.' : 'The guide could not be loaded. Check your connection.'}
        <Button className="exercise-guide__retry" onClick={() => { void library.refetch(); void english.refetch() }} type="button" variant="ghost">{fa ? 'دوباره' : 'Retry'}</Button>
      </div>
    )
  }
  if (!match) {
    return <div className="exercise-guide">{fa ? 'برای این حرکت هنوز راهنمایی نداریم.' : 'There is no guide for this exercise yet.'}</div>
  }

  const text = fa
    ? { muscles: match.muscles, steps: match.steps, tip: match.tip ?? undefined, eq: match.eq }
    : english.data?.[match.id]
  if (!text) {
    return <div className="exercise-guide">{fa ? 'برای این حرکت هنوز راهنمایی نداریم.' : 'There is no guide for this exercise yet.'}</div>
  }
  const name = fa ? match.fa : match.en

  return (
    <div className="exercise-guide">
      {hideVideo ? null : <ExerciseVideo exerciseId={match.id} label={fa ? `نمایش حرکت ${name}` : `${name} demonstration`} />}
      <div className="exercise-guide__body">
        <p className="exercise-guide__meta">
          <strong>{fa ? 'عضلات: ' : 'Muscles: '}</strong>{text.muscles}
          {text.eq?.length ? <><br /><strong>{fa ? 'وسیله: ' : 'Equipment: '}</strong>{text.eq.join(fa ? '، ' : ', ')}</> : null}
        </p>
        <ol className="exercise-guide__steps">
          {text.steps.map((step, index) => (
            <li key={step}><span aria-hidden="true">{formatNumber(index + 1, locale)}</span>{step}</li>
          ))}
        </ol>
        {text.tip ? <p className="exercise-guide__tip"><strong>{fa ? 'نکته: ' : 'Tip: '}</strong>{text.tip}</p> : null}
      </div>
    </div>
  )
}
