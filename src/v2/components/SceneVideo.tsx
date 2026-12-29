import './stage.css'

/** One exercise in the plaster studio, for pages outside the app: no library, no account. */
export function SceneVideo({ id }: { id: string }) {
  const still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
  return (
    <video
      aria-hidden="true"
      autoPlay={!still}
      className="stage__video"
      data-glisse-backdrop=""
      disablePictureInPicture
      key={id}
      loop
      muted
      onLoadedMetadata={still ? (event) => { event.currentTarget.currentTime = event.currentTarget.duration / 2 } : undefined}
      playsInline
      src={`/exercise-video/v1/${id}.mp4`}
    />
  )
}
