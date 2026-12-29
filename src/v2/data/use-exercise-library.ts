import { useQuery } from '@tanstack/react-query'
import { loadExerciseLibrary } from './exercise-library'

const DAY_MS = 86_400_000

export function useExerciseLibrary() {
  return useQuery({ queryKey: ['exercise-library'], queryFn: loadExerciseLibrary, staleTime: 3 * DAY_MS, gcTime: Infinity, retry: 1 })
}
