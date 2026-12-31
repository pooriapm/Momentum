import { useQuery, useQueryClient } from '@tanstack/react-query'
import { loadWorkoutSession, type WorkoutSession } from '../data/workout'
import type { WorkoutBlock } from '../data/types'

/** Today's session. Today and the training screen read the same one, so both know how far it is. */
export function useWorkoutSession({ workout, localDate, preview, enabled = true }: {
  workout: WorkoutBlock | null
  localDate: string
  preview: boolean
  enabled?: boolean
}) {
  const client = useQueryClient()
  const key = ['workout-session', preview ? 'preview' : 'account', localDate, workout?.id ?? '']
  const query = useQuery<WorkoutSession | null>({
    queryKey: key,
    queryFn: () => loadWorkoutSession(localDate, workout!.id),
    enabled: enabled && !preview && Boolean(workout),
    gcTime: Infinity,
    staleTime: 60_000,
  })

  return {
    session: query.data ?? null,
    /** False until the saved session has loaded, so nobody reads "not started" from a loading state. */
    known: preview || query.isSuccess,
    failed: query.isError,
    retry: () => { void query.refetch() },
    async store(value: WorkoutSession) {
      await client.cancelQueries({ queryKey: key })
      client.setQueryData(key, value)
    },
  }
}
