import { useQuery } from '@tanstack/react-query'
import { useEffect, useRef } from 'react'
import { loadExerciseVideo } from '../data/exercise-library'

/** The looping demonstration of one exercise. It can sit behind glass, which bends its picture. */
export function ExerciseVideo({ exerciseId, label, className = 'exercise-guide__video' }: { exerciseId: string; label: string; className?: string }) {
  const host = useRef<HTMLVideoElement>(null)
  const video = useQuery({ queryKey: ['exercise-video', exerciseId], queryFn: () => loadExerciseVideo(exerciseId), staleTime: Infinity, retry: 1 })
  const blob = video.data
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

  useEffect(() => {
    const player = host.current
    if (!player || !blob) return
    const url = URL.createObjectURL(blob)
    player.src = url
    return () => {
      player.removeAttribute('src')
      URL.revokeObjectURL(url)
    }
  }, [blob])

  if (video.isError) return null
  return (
    <video
      aria-label={label}
      autoPlay={!still}
      className={className}
      controls={still && className === 'exercise-guide__video'}
      data-glisse-backdrop=""
      disablePictureInPicture
      loop
      muted
      // With reduced motion the video waits on its middle frame, where the movement is clearest.
      onLoadedMetadata={still ? (event) => { event.currentTarget.currentTime = event.currentTarget.duration / 2 } : undefined}
      playsInline
      ref={host}
    />
  )
}
